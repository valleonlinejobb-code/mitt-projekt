import { AnimatePresence } from 'motion/react'
import { useEffect, useState } from 'react'
import { configureFeedback } from './lib/feedback'
import {
  applyResult,
  checkWin,
  createRoles,
  decideVote,
  emptyPicks,
  resolveNight,
  shuffle,
  type NightPicks,
  type Player,
  type Roles,
  type Winner,
} from './lib/game'
import { loadSession, loadStored, saveSession, saveStored, type Saved } from './lib/storage'
import { useCloudSync } from './lib/useCloudSync'
import { Morning, Out, Result } from './screens/Day'
import { Night } from './screens/Night'
import { RulesPanel, SettingsPanel, StatsPanel } from './screens/Panels'
import { Reveal } from './screens/Reveal'
import { Setup } from './screens/Setup'
import { Vote } from './screens/Vote'

type Phase =
  | { kind: 'reveal'; index: number }
  | { kind: 'night'; order: string[]; step: number; picks: NightPicks }
  | { kind: 'morning'; killed: string | null }
  | { kind: 'vote'; runoff: string[] | null }
  | { kind: 'out'; votes: Record<string, string>; out: string | null }
  | { kind: 'result'; winner: Winner }

type Session = {
  players: Player[]
  roles: Roles
  alive: string[]
  night: number
  phase: Phase
}

type Panel = 'settings' | 'rules' | 'stats' | null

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

  const settings = data.settings
  const update = (patch: Partial<Saved>) => setData((d) => ({ ...d, ...patch }))
  const setPhase = (phase: Phase, patch: Partial<Session> = {}) => setSession((s) => (s ? { ...s, ...patch, phase } : s))

  const startGame = () => {
    const players = data.players.map((p, i) => ({ ...p, name: p.name.trim() || `Spelare ${i + 1}` }))
    const roles = createRoles(players, settings)
    if ('error' in roles) return setError(roles.error)
    setError(null)
    update({ players, roundsPlayed: data.roundsPlayed + 1 })
    setSession({ players, roles, alive: players.map((p) => p.id), night: 1, phase: { kind: 'reveal', index: 0 } })
  }

  const startNight = (s: Session, night: number, alive = s.alive) =>
    setPhase({ kind: 'night', order: shuffle(alive), step: 0, picks: emptyPicks() }, { night, alive })

  const finish = (s: Session, winner: Winner) => {
    setData((d) => ({ ...d, stats: applyResult(d.stats, s.players, s.roles, winner) }))
    setPhase({ kind: 'result', winner })
  }

  const onAct = (s: Session, ph: Extract<Phase, { kind: 'night' }>, target: string | null) => {
    const actor = ph.order[ph.step]
    const kind = s.roles[actor]
    const picks: NightPicks = { ...ph.picks, mafia: { ...ph.picks.mafia } }
    if (target) {
      if (kind === 'mafia') picks.mafia[actor] = target
      else if (kind === 'doctor') picks.save = target
      else if (kind === 'police') picks.check = target
    }
    if (ph.step + 1 < ph.order.length) return setPhase({ ...ph, step: ph.step + 1, picks })
    const res = resolveNight(picks)
    const alive = res.killed ? s.alive.filter((id) => id !== res.killed) : s.alive
    setPhase({ kind: 'morning', killed: res.killed }, { alive })
  }

  const onVotes = (s: Session, votes: Record<string, string>, runoff: string[] | null) => {
    const d = decideVote(votes, runoff !== null)
    if (d.kind === 'runoff') return setPhase({ kind: 'vote', runoff: d.candidates })
    if (d.kind === 'none') return setPhase({ kind: 'out', votes, out: null })
    setPhase({ kind: 'out', votes, out: d.playerId }, { alive: s.alive.filter((id) => id !== d.playerId) })
  }

  const exit = () => {
    setSession(null)
    setPanel(null)
  }

  const s = session
  const phaseKey = s ? `${s.phase.kind}-${s.night}-${s.phase.kind === 'night' ? s.phase.step : s.phase.kind === 'vote' ? (s.phase.runoff?.join() ?? 'v') : ''}` : 'setup'

  return (
    <>
      <AnimatePresence mode="wait">
        {!s && (
          <Setup key="setup" players={data.players} settings={settings} error={error} cloud={cloud} onPlayers={(players) => update({ players })} onStart={startGame} open={setPanel} />
        )}
        {s?.phase.kind === 'reveal' && (
          <Reveal
            key={phaseKey}
            players={s.players}
            roles={s.roles}
            startIndex={s.phase.index}
            onProgress={(index) => setPhase({ kind: 'reveal', index })}
            onDone={() => startNight(s, 1)}
            onAbort={exit}
          />
        )}
        {s?.phase.kind === 'night' &&
          (() => {
            const ph = s.phase
            return (
              <Night
                key={phaseKey}
                players={s.players}
                roles={s.roles}
                alive={s.alive}
                actorId={ph.order[ph.step]}
                step={ph.step}
                total={ph.order.length}
                night={s.night}
                picks={ph.picks}
                onAct={(t) => onAct(s, ph, t)}
                onAbort={exit}
              />
            )
          })()}
        {s?.phase.kind === 'morning' &&
          (() => {
            const ph = s.phase
            return (
              <Morning
                key={phaseKey}
                players={s.players}
                roles={s.roles}
                alive={s.alive}
                killed={ph.killed}
                revealRoles={settings.revealRoles}
                night={s.night}
                onContinue={() => {
                  const w = checkWin(s.roles, s.alive)
                  if (w) finish(s, w)
                  else setPhase({ kind: 'vote', runoff: null })
                }}
              />
            )
          })()}
        {s?.phase.kind === 'vote' &&
          (() => {
            const runoff = s.phase.runoff
            const living = s.players.filter((p) => s.alive.includes(p.id))
            return (
              <Vote
                key={phaseKey}
                mode={settings.voteMode}
                voters={living}
                candidates={runoff ? living.filter((p) => runoff.includes(p.id)) : living}
                isRunoff={runoff !== null}
                onResult={(v) => onVotes(s, v, runoff)}
              />
            )
          })()}
        {s?.phase.kind === 'out' &&
          (() => {
            const ph = s.phase
            return (
              <Out
                key={phaseKey}
                players={s.players}
                roles={s.roles}
                votes={ph.votes}
                outId={ph.out}
                revealRoles={settings.revealRoles}
                onContinue={() => {
                  const w = checkWin(s.roles, s.alive)
                  if (w) finish(s, w)
                  else startNight(s, s.night + 1)
                }}
              />
            )
          })()}
        {s?.phase.kind === 'result' && (
          <Result key={phaseKey} players={s.players} roles={s.roles} winner={s.phase.winner} stats={data.stats} onNext={startGame} onHome={exit} />
        )}
      </AnimatePresence>

      <SettingsPanel open={panel === 'settings'} onClose={() => setPanel(null)} settings={settings} onSettings={(s2) => update({ settings: s2 })} />
      <RulesPanel open={panel === 'rules'} onClose={() => setPanel(null)} />
      <StatsPanel open={panel === 'stats'} onClose={() => setPanel(null)} stats={data.stats} players={data.players} onReset={() => update({ stats: {} })} />
    </>
  )
}
