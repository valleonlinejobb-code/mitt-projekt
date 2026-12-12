import { AnimatePresence } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import type { Draft } from './components/Canvas'
import { configureFeedback } from './lib/feedback'
import {
  allCategories,
  applyResult,
  clampSettings,
  createRound,
  decideVote,
  rememberWord,
  simplify,
  winnerAfter,
  type Player,
  type Round,
  type Stroke,
  type Winner,
} from './lib/game'
import { loadSession, loadStored, saveSession, saveStored, type Saved } from './lib/storage'
import { useCloudSync } from './lib/useCloudSync'
import { Draw } from './screens/Draw'
import { Accused, LastGuess, Result } from './screens/Outcome'
import { CategoriesPanel, RulesPanel, SettingsPanel, StatsPanel } from './screens/Panels'
import { Reveal } from './screens/Reveal'
import { Setup } from './screens/Setup'
import { Vote } from './screens/Vote'

type Phase =
  | { kind: 'reveal'; index: number }
  | { kind: 'draw' }
  | { kind: 'vote'; runoff: string[] | null }
  | { kind: 'accused'; votes: Record<string, string>; target: string }
  | { kind: 'guess'; target: string }
  | { kind: 'result'; winner: Winner; reason: string }

type Session = {
  round: Round
  players: Player[]
  strokes: Stroke[]
  turn: number
  phase: Phase
}

type Panel = 'categories' | 'settings' | 'rules' | 'stats' | null

export default function App() {
  const [stored] = useState(() => loadStored())
  const [data, setData] = useState<Saved>(stored.data)
  const [session, setSession] = useState<Session | null>(() => loadSession<Session>())
  const [panel, setPanel] = useState<Panel>(null)
  const [error, setError] = useState<string | null>(null)

  // Varje ändring sparas på enheten och i ditt konto. En ny enhet får tillbaka allt från kontot.
  const cloud = useCloudSync({
    data,
    initialSavedAt: stored.savedAt,
    onRemote: (remote, at) => {
      setData(remote)
      saveStored(remote, at)
    },
  })
  useEffect(() => saveSession(session), [session])
  useEffect(() => configureFeedback(data.settings), [data.settings])

  const categories = useMemo(() => allCategories(data.customWords), [data.customWords])
  const settings = clampSettings(data.settings)
  const update = (patch: Partial<Saved>) => setData((d) => ({ ...d, ...patch }))

  const startRound = () => {
    const players = data.players.map((p, i) => ({ ...p, name: p.name.trim() || `Spelare ${i + 1}` }))
    const round = createRound({ players, settings, customWords: data.customWords, recentWords: data.recentWords, number: data.roundsPlayed + 1 })
    if ('error' in round) {
      setError(round.error)
      return
    }
    setError(null)
    update({ players, recentWords: rememberWord(data.recentWords, round.word), roundsPlayed: data.roundsPlayed + 1 })
    setSession({ round, players, strokes: [], turn: 0, phase: { kind: 'reveal', index: 0 } })
  }

  const setPhase = (phase: Phase, patch: Partial<Session> = {}) => setSession((s) => (s ? { ...s, ...patch, phase } : s))

  const finish = (winner: Winner, reason: string) => {
    if (!session) return
    setData((d) => ({ ...d, stats: applyResult(d.stats, session.players, session.round, winner) }))
    setPhase({ kind: 'result', winner, reason })
  }

  const turnDone = (draft: Draft) => {
    if (!session) return
    const added: Stroke[] = draft.map((pts) => ({ by: session.round.order[session.turn], turn: session.turn, pts: simplify(pts) }))
    const strokes = [...session.strokes, ...added]
    const turn = session.turn + 1
    if (turn >= session.round.order.length) setPhase({ kind: 'vote', runoff: null }, { strokes, turn })
    else setPhase({ kind: 'draw' }, { strokes, turn })
  }

  const onVotes = (votes: Record<string, string>, runoff: string[] | null) => {
    const decision = decideVote(votes, runoff !== null)
    if (decision.kind === 'runoff') return setPhase({ kind: 'vote', runoff: decision.candidates })
    if (decision.kind === 'tie') return finish('fake', winnerAfter(session!.round, null, false).reason)
    setPhase({ kind: 'accused', votes, target: decision.playerId })
  }

  const afterAccused = (target: string) => {
    if (!session) return
    if (target !== session.round.fakeId) return finish('fake', winnerAfter(session.round, target, false).reason)
    if (settings.lastGuess) return setPhase({ kind: 'guess', target })
    finish('artists', winnerAfter(session.round, target, false).reason)
  }

  const exit = () => {
    setSession(null)
    setPanel(null)
  }

  const s = session
  const nameOf = (id: string) => s?.players.find((p) => p.id === id)?.name ?? '?'
  const phaseKey = s ? `${s.phase.kind}-${s.turn}-${s.phase.kind === 'vote' ? (s.phase.runoff?.join() ?? 'v') : ''}` : 'setup'

  return (
    <>
      <AnimatePresence mode="wait">
        {!s && (
          <Setup
            key="setup"
            players={data.players}
            settings={settings}
            categories={categories}
            error={error}
            cloud={cloud}
            onPlayers={(players) => update({ players })}
            onSettings={(s2) => update({ settings: s2 })}
            onStart={startRound}
            open={setPanel}
          />
        )}
        {s?.phase.kind === 'reveal' && (
          <Reveal
            key={phaseKey}
            round={s.round}
            players={s.players}
            startIndex={s.phase.index}
            onProgress={(index) => setPhase({ kind: 'reveal', index })}
            onDone={() => setPhase({ kind: 'draw' })}
            onAbort={exit}
          />
        )}
        {s?.phase.kind === 'draw' && (
          <Draw key={phaseKey} round={s.round} players={s.players} strokes={s.strokes} turn={s.turn} mode={settings.mode} onDone={turnDone} onAbort={exit} />
        )}
        {s?.phase.kind === 'vote' &&
          (() => {
            const runoff = s.phase.runoff
            return (
              <Vote
                key={phaseKey}
                mode={settings.voteMode}
                voters={s.players}
                candidates={runoff ? s.players.filter((p) => runoff.includes(p.id)) : s.players}
                isRunoff={runoff !== null}
                onResult={(v) => onVotes(v, runoff)}
                onBack={() => setPhase({ kind: 'draw' }, { turn: s.round.order.length - 1, strokes: s.strokes.filter((x) => x.turn < s.round.order.length - 1) })}
              />
            )
          })()}
        {s?.phase.kind === 'accused' &&
          (() => {
            const ph = s.phase
            return (
              <Accused
                key={phaseKey}
                players={s.players}
                votes={ph.votes}
                accusedId={ph.target}
                isFake={ph.target === s.round.fakeId}
                lastGuess={settings.lastGuess}
                onContinue={() => afterAccused(ph.target)}
              />
            )
          })()}
        {s?.phase.kind === 'guess' &&
          (() => {
            const ph = s.phase
            return (
              <LastGuess
                key={phaseKey}
                fakeName={nameOf(ph.target)}
                word={s.round.word}
                strokes={s.strokes}
                players={s.players}
                onDecide={(correct) => finish(correct ? 'fake' : 'artists', winnerAfter(s.round, ph.target, correct).reason)}
              />
            )
          })()}
        {s?.phase.kind === 'result' && (
          <Result
            key={phaseKey}
            round={s.round}
            players={s.players}
            strokes={s.strokes}
            winner={s.phase.winner}
            reason={s.phase.reason}
            stats={data.stats}
            onNext={startRound}
            onHome={exit}
          />
        )}
      </AnimatePresence>

      <CategoriesPanel
        open={panel === 'categories'}
        onClose={() => setPanel(null)}
        categories={categories}
        settings={settings}
        onSettings={(s2) => update({ settings: s2 })}
        customWords={data.customWords}
        onCustomWords={(customWords) => update({ customWords })}
      />
      <SettingsPanel open={panel === 'settings'} onClose={() => setPanel(null)} settings={settings} onSettings={(s2) => update({ settings: s2 })} />
      <RulesPanel open={panel === 'rules'} onClose={() => setPanel(null)} />
      <StatsPanel open={panel === 'stats'} onClose={() => setPanel(null)} stats={data.stats} players={data.players} onReset={() => update({ stats: {} })} />
    </>
  )
}
