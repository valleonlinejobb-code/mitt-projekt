import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { Canvas, InkBar, type Draft } from '../components/Canvas'
import { Button, Screen } from '../components/ui'
import { feedback } from '../lib/feedback'
import { MIN_INK, colorOf, roleFor, strokeLength, type Player, type Round, type Stroke, type StrokeMode } from '../lib/game'
import { RoleFace } from './Reveal'

/**
 * En tur: först ett neutralt "skicka vidare", sedan ritytan. Den som ritar kan hålla
 * nedtryckt för att se sitt ord igen, men ordet visas aldrig annars.
 */
export function Draw({
  round,
  players,
  strokes,
  turn,
  mode,
  onDone,
  onAbort,
}: {
  round: Round
  players: Player[]
  strokes: Stroke[]
  turn: number
  mode: StrokeMode
  onDone: (pts: Draft) => void
  onAbort: () => void
}) {
  const [stage, setStage] = useState<'pass' | 'draw'>('pass')
  const [draft, setDraft] = useState<Draft>([])
  const [peek, setPeek] = useState(false)
  const playerId = round.order[turn]
  const idx = players.findIndex((p) => p.id === playerId)
  const player = players[idx]
  const color = colorOf(idx)
  const colors = useMemo(() => Object.fromEntries(players.map((p, i) => [p.id, colorOf(i).hex])), [players])
  const total = round.order.length

  useEffect(() => {
    const hide = () => document.hidden && setPeek(false)
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [])

  const drawn = draft.reduce((n, p) => n + strokeLength(p), 0)
  const role = peek ? roleFor(round, playerId) : null

  const header = (
    <header className="flex items-center justify-between">
      <button onClick={onAbort} className="text-sm text-mute hover:text-ivory">
        Avbryt
      </button>
      <span className="text-sm text-mute tabular-nums" aria-label="Tur">
        Tur {turn + 1} av {total}
      </span>
    </header>
  )

  if (stage === 'pass')
    return (
      <Screen>
        {header}
        <section className="flex flex-1 flex-col items-center justify-center text-center">
          <p className="text-mute">Skicka mobilen till</p>
          <h1 className="mt-1 font-display text-5xl font-extrabold tracking-tight text-balance">{player.name}</h1>
          <p className="mt-2 flex items-center gap-2 text-lg" style={{ color: color.hex }}>
            <span className="size-3.5 rounded-full" style={{ background: color.hex, boxShadow: `0 0 12px ${color.hex}` }} />
            ritar med {color.name.toLowerCase()}
          </p>
          <div className="mt-6 w-full max-w-xs opacity-90">
            <Canvas strokes={strokes} colors={colors} label="Teckningen hittills" />
          </div>
          <Button variant="primary" className="mt-8 h-16 w-full max-w-sm text-lg" onClick={() => setStage('draw')}>
            Jag är {player.name}
          </Button>
        </section>
      </Screen>
    )

  const ready = drawn >= MIN_INK

  return (
    <Screen className="no-select">
      {header}
      <section className="mt-3 flex items-center gap-2.5">
        <span className="size-4 rounded-full" style={{ background: color.hex, boxShadow: `0 0 12px ${color.hex}` }} />
        <h1 className="font-display text-2xl font-extrabold">{player.name} ritar</h1>
      </section>
      <p className="mt-1 text-sm text-mute">
        {mode === 'line' ? 'Rita ett enda sammanhängande streck.' : 'Rita med dina streck tills bläcket tar slut.'}
      </p>

      <div className="relative mt-3">
        <Canvas
          strokes={strokes}
          colors={colors}
          turn={{ by: playerId, color: color.hex, mode }}
          draft={draft}
          onDraft={(d) => {
            setDraft(d)
            feedback('tap')
          }}
          label="Ritytan"
        />
        <AnimatePresence>
          {role && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl border border-brass/40 bg-[#221d14]/97 p-6 text-center"
            >
              <RoleFace role={role} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {mode === 'ink' && (
        <div className="mt-3">
          <InkBar draft={draft} />
        </div>
      )}

      <button
        onPointerDown={(e) => {
          ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
          setPeek(true)
        }}
        onPointerUp={() => setPeek(false)}
        onPointerCancel={() => setPeek(false)}
        onContextMenu={(e) => e.preventDefault()}
        className="mt-3 h-12 w-full touch-none rounded-2xl border border-dashed border-line text-sm text-mute"
      >
        Håll för att se mitt ord igen
      </button>

      <div className="flex-1" />
      <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
        <Button disabled={draft.length === 0} onClick={() => setDraft([])} className="h-14">
          Rita om
        </Button>
        <Button variant="primary" disabled={!ready} onClick={() => onDone(draft)} className="h-14 text-lg">
          Klart
        </Button>
      </div>
    </Screen>
  )
}
