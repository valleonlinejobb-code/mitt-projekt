import { motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useReplay } from '../components/Canvas'
import { Button, Screen, cx } from '../components/ui'
import { feedback } from '../lib/feedback'
import { POINTS, colorOf, tally, type Player, type Round, type Stats, type Stroke, type Winner } from '../lib/game'
import { Brush } from './Setup'

const nameIn = (players: Player[]) => (id: string) => players.find((p) => p.id === id)?.name ?? '?'

/** Anklagelsen avslöjas: var det den falska? */
export function Accused({
  players,
  votes,
  accusedId,
  isFake,
  lastGuess,
  onContinue,
}: {
  players: Player[]
  votes: Record<string, string>
  accusedId: string
  isFake: boolean
  lastGuess: boolean
  onContinue: () => void
}) {
  const [revealed, setRevealed] = useState(false)
  const name = nameIn(players)
  const counts = tally(votes)
  useEffect(() => {
    const t = setTimeout(() => {
      setRevealed(true)
      feedback(isFake ? 'win' : 'lose')
    }, 1400)
    return () => clearTimeout(t)
  }, [isFake])

  return (
    <Screen>
      <section className="flex flex-1 flex-col items-center justify-center text-center">
        <p className="text-xs font-semibold tracking-[0.14em] text-mute uppercase">Ni anklagade</p>
        <h1 className="mt-1 font-display text-5xl font-extrabold tracking-tight text-balance">{name(accusedId)}</h1>
        <p className="mt-1 text-mute">{counts[accusedId] ?? 0} röster</p>
        <div className="mt-8 grid h-40 place-items-center">
          {!revealed ? (
            <motion.span animate={{ rotate: [0, -6, 6, 0] }} transition={{ duration: 0.8, repeat: Infinity }} className="font-display text-6xl text-mute">
              ?
            </motion.span>
          ) : (
            <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 240, damping: 14 }} className="flex flex-col items-center">
              {isFake ? (
                <>
                  <Brush className="size-20 text-signal" />
                  <span className="mt-2 font-display text-3xl font-extrabold text-signal">var den falska!</span>
                </>
              ) : (
                <>
                  <span className="grid size-20 place-items-center rounded-full bg-brass/15 font-display text-4xl text-brass">✕</span>
                  <span className="mt-2 font-display text-3xl font-extrabold text-brass">var oskyldig</span>
                </>
              )}
            </motion.div>
          )}
        </div>
        {revealed && isFake && lastGuess && <p className="max-w-sm text-mute">Men den falska får en sista chans att gissa ordet.</p>}
      </section>
      <Button variant="primary" className="h-16 w-full text-lg" disabled={!revealed} onClick={onContinue}>
        {revealed ? (isFake && lastGuess ? 'Sista chansen' : 'Visa resultatet') : 'Avslöjar…'}
      </Button>
    </Screen>
  )
}

/** Sista chansen: den falska säger sin gissning högt och gruppen avgör. */
export function LastGuess({
  fakeName,
  word,
  strokes,
  players,
  onDecide,
}: {
  fakeName: string
  word: string
  strokes: Stroke[]
  players: Player[]
  onDecide: (correct: boolean) => void
}) {
  const [shown, setShown] = useState(false)
  const colors = useMemo(() => Object.fromEntries(players.map((p, i) => [p.id, colorOf(i).hex])), [players])
  const { fraction, play } = useReplay()
  return (
    <Screen>
      <section className="flex flex-1 flex-col items-center justify-center text-center">
        <p className="text-xs font-semibold tracking-[0.14em] text-signal uppercase">Sista chansen</p>
        <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight text-balance">{fakeName}, vad föreställde teckningen?</h1>
        <p className="mt-2 max-w-sm text-mute">Titta på teckningen och säg din gissning högt. Gissar du rätt vinner du ändå.</p>
        <div className="mt-4 w-full max-w-xs">
          <Canvas strokes={strokes} colors={colors} fraction={fraction} label="Teckningen ni ritade" />
          <button onClick={play} className="mt-2 text-sm text-brass hover:underline">
            Spela upp igen
          </button>
        </div>
        {!shown ? (
          <Button className="mt-6 h-14 w-full max-w-sm" onClick={() => setShown(true)}>
            Gissningen är sagd – visa ordet
          </Button>
        ) : (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6 w-full max-w-sm">
            <p className="text-sm text-mute">Ordet var</p>
            <p className="mt-1 font-display text-4xl font-extrabold text-brass">{word}</p>
            <p className="mt-6 text-sm text-mute">Var gissningen rätt?</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button className="h-14" onClick={() => onDecide(false)}>
                Fel
              </Button>
              <Button variant="primary" className="h-14" onClick={() => onDecide(true)}>
                Rätt
              </Button>
            </div>
          </motion.div>
        )}
      </section>
    </Screen>
  )
}

export function Result({
  round,
  players,
  strokes,
  winner,
  reason,
  stats,
  onNext,
  onHome,
}: {
  round: Round
  players: Player[]
  strokes: Stroke[]
  winner: Winner
  reason: string
  stats: Stats
  onNext: () => void
  onHome: () => void
}) {
  const name = nameIn(players)
  const artistsWon = winner === 'artists'
  useEffect(() => feedback(artistsWon ? 'win' : 'lose'), [artistsWon])
  const colors = useMemo(() => Object.fromEntries(players.map((p, i) => [p.id, colorOf(i).hex])), [players])
  const standings = [...players].sort((a, b) => (stats[b.name]?.points ?? 0) - (stats[a.name]?.points ?? 0))

  // Uppspelning av teckningen, streck för streck
  const [frac, setFrac] = useState(1)
  const raf = useRef(0)
  const replay = () => {
    cancelAnimationFrame(raf.current)
    const start = performance.now()
    const dur = 4500
    const tick = (now: number) => {
      const f = Math.min((now - start) / dur, 1)
      setFrac(f)
      if (f < 1) raf.current = requestAnimationFrame(tick)
    }
    setFrac(0)
    raf.current = requestAnimationFrame(tick)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  return (
    <Screen>
      <section className="mt-2 rounded-[32px] border border-line bg-panel p-5 text-center">
        <p className={cx('text-xs font-semibold tracking-[0.2em] uppercase', artistsWon ? 'text-brass' : 'text-signal')}>{reason}</p>
        <motion.h1
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.1 }}
          className={cx('mt-2 font-display text-4xl font-extrabold tracking-tight', artistsWon ? 'text-ivory' : 'text-signal')}
        >
          {artistsWon ? 'Konstnärerna vinner' : 'Den falska vinner'}
        </motion.h1>
        <div className="mt-4 grid gap-3 text-left sm:grid-cols-2">
          <div className="rounded-2xl bg-ink/50 p-4">
            <div className="text-xs tracking-[0.14em] text-mute uppercase">Ordet</div>
            <div className="mt-1 font-display text-2xl font-bold text-brass" data-testid="result-word">
              {round.word}
            </div>
            <div className="text-sm text-mute">{round.categoryName}</div>
          </div>
          <div className="rounded-2xl bg-ink/50 p-4">
            <div className="text-xs tracking-[0.14em] text-mute uppercase">Den falska</div>
            <div className="mt-1 font-display text-2xl font-bold text-signal" data-testid="result-fake">
              {name(round.fakeId)}
            </div>
          </div>
        </div>
      </section>

      <section className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-[0.14em] text-mute uppercase">Teckningen</h2>
          <button onClick={replay} className="text-sm text-brass hover:underline">
            Spela upp igen
          </button>
        </div>
        <Canvas strokes={strokes} colors={colors} fraction={frac} label="Den färdiga teckningen" />
      </section>

      <section className="mt-6">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-xs font-semibold tracking-[0.14em] text-mute uppercase">Poängställning</h2>
          <span className="text-sm text-mute">+{artistsWon ? POINTS.artist : POINTS.fake} till {artistsWon ? 'konstnärerna' : 'den falska'}</span>
        </div>
        <ol className="space-y-1.5">
          {standings.map((p, i) => {
            const isFake = p.id === round.fakeId
            const won = isFake !== artistsWon
            return (
              <li key={p.id} className="flex items-center gap-3 rounded-2xl bg-panel px-4 py-2.5">
                <span className="w-5 text-sm text-mute tabular-nums">{i + 1}</span>
                <span className="size-2.5 rounded-full" style={{ background: colors[p.id] }} />
                <span className="flex-1 truncate font-medium">
                  {p.name}
                  {isFake && <Brush className="ml-1.5 inline size-4 align-[-2px] text-signal" />}
                </span>
                {won && <span className="text-sm text-ok">+{isFake ? POINTS.fake : POINTS.artist}</span>}
                <span className="w-8 text-right font-display text-lg font-bold tabular-nums">{stats[p.name]?.points ?? 0}</span>
              </li>
            )
          })}
        </ol>
      </section>

      <div className="mt-8 grid grid-cols-[auto_1fr] gap-2">
        <Button className="h-16" onClick={onHome}>
          Ändra
        </Button>
        <Button variant="primary" className="h-16 text-lg" onClick={onNext}>
          Ny runda
        </Button>
      </div>
    </Screen>
  )
}
