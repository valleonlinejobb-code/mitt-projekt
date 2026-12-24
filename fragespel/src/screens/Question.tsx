import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Options } from '../components/Options'
import { Timer } from '../components/Timer'
import { Button, Screen } from '../components/ui'
import { TEAM_COLORS, maxWager, optionsFor, resolveCell, scores, type Cell, type Game } from '../lib/game'
import { play } from '../lib/sound'

export function Question({
  game, setGame, cell, category, onClose,
}: {
  game: Game
  setGame: (g: Game) => void
  cell: Cell
  category: string
  onClose: () => void
}) {
  const chooser = game.teams[game.chooser]
  const max = maxWager(game, chooser.id)
  const [wager, setWager] = useState<number | null>(null)
  const [draft, setDraft] = useState(Math.min(max, cell.value))
  const [marks, setMarks] = useState<Record<string, 1 | -1>>({})
  const [shown, setShown] = useState(false)
  const [options, setOptions] = useState(cell.options)
  const [spare] = useState(() => cell.options ?? optionsFor(cell.q, Math.random))
  const value = cell.double ? (wager ?? 0) : cell.value
  const teams = cell.double ? [chooser] : game.teams
  const s = scores(game)
  const step = 100

  const mark = (id: string, m: 1 | -1) => {
    const next = { ...marks }
    if (next[id] === m) delete next[id]
    else {
      // Bara ett lag kan ha rätt
      if (m === 1) for (const k of Object.keys(next)) if (next[k] === 1) delete next[k]
      next[id] = m
      play(m === 1 ? 'right' : 'wrong')
      if (m === 1) setShown(true)
    }
    setMarks(next)
  }
  const done = () => {
    setGame(resolveCell(game, cell, marks, cell.double ? wager! : undefined))
    onClose()
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        setShown(true)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  if (cell.double && wager === null)
    return (
      <Screen className="items-center justify-center text-center">
        <motion.h1
          initial={{ scale: 0.5, rotate: -6 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 14 }}
          className="font-display text-[clamp(2.8rem,13vw,5rem)] leading-none font-extrabold text-gold"
        >
          Dubbel&shy;chans!
        </motion.h1>
        <p className="mt-4 text-lg">
          <b style={{ color: TEAM_COLORS[chooser.color] }}>{chooser.name}</b> svarar ensamma i <b>{category}</b>.
        </p>
        <p className="text-mute">Hur många poäng satsar ni? Ni har {s[chooser.id]}.</p>
        <p className="mt-5 font-display text-6xl font-extrabold tabular-nums" aria-live="polite">{draft}</p>
        <input
          type="range"
          aria-label="Satsning"
          min={Math.min(step, max)}
          max={max}
          step={step / 2}
          value={draft}
          onChange={(e) => setDraft(Number(e.target.value))}
          className="mt-3 w-full max-w-sm accent-[#ffc94a]"
        />
        <div className="mt-6 grid w-full max-w-sm grid-cols-2 gap-2">
          <Button onClick={() => setDraft(max)}>Satsa allt ({max})</Button>
          <Button variant="primary" onClick={() => setWager(draft)}>Visa frågan</Button>
        </div>
        <Button variant="ghost" className="mt-2" onClick={onClose}>Tillbaka till tavlan</Button>
      </Screen>
    )

  return (
    <Screen className="!max-w-3xl">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" className="px-3" onClick={onClose}>‹ Tavlan</Button>
        <p className="min-w-0 truncate text-right font-semibold">
          {category} <span className="text-gold">{value}</span>
        </p>
      </div>

      <div className="flex flex-1 flex-col justify-center gap-5 py-6 text-center">
        <motion.p
          initial={{ scale: 0.9, opacity: 0.3 }}
          animate={{ scale: 1, opacity: 1 }}
          className="font-display text-[clamp(1.6rem,6vw,2.8rem)] leading-tight font-bold text-balance"
        >
          {cell.q.q}
        </motion.p>
        {options && <Options options={options} answer={cell.q.a} shown={shown} onCorrect={() => setShown(true)} />}
        {game.settings.timer > 0 && <Timer seconds={game.settings.timer} stopped={shown} />}
        {shown ? (
          <motion.p
            initial={{ rotateX: 80, opacity: 0 }}
            animate={{ rotateX: 0, opacity: 1 }}
            data-testid="answer"
            className="mx-auto max-w-full rounded-2xl bg-gold px-6 py-3 font-display text-[clamp(1.4rem,5vw,2.2rem)] font-extrabold break-words text-ink"
          >
            {cell.q.a}
          </motion.p>
        ) : (
          <div className="flex flex-wrap justify-center gap-2">
            {!options && spare && <Button variant="ghost" onClick={() => setOptions(spare)}>Ge alternativ</Button>}
            <Button onClick={() => setShown(true)}>Visa svaret</Button>
          </div>
        )}
      </div>

      <ul className="space-y-2" aria-label="Vem svarade?">
        {teams.map((t) => (
          <li key={t.id} className="flex items-center gap-2 rounded-2xl bg-panel p-2 pl-3">
            <span className="size-3 shrink-0 rounded-full" style={{ background: TEAM_COLORS[t.color] }} />
            <span className="min-w-0 flex-1 truncate font-semibold">{t.name}</span>
            <button
              aria-pressed={marks[t.id] === -1}
              aria-label={`Fel för ${t.name}`}
              onClick={() => mark(t.id, -1)}
              className={`min-h-11 rounded-xl px-4 font-bold ${marks[t.id] === -1 ? 'bg-signal text-ink' : 'bg-panel-2 text-signal hover:bg-line'}`}
            >
              Fel{game.settings.minus ? ` −${value}` : ''}
            </button>
            <button
              aria-pressed={marks[t.id] === 1}
              aria-label={`Rätt för ${t.name}`}
              onClick={() => mark(t.id, 1)}
              className={`min-h-11 rounded-xl px-4 font-bold ${marks[t.id] === 1 ? 'bg-mint text-ink' : 'bg-panel-2 text-mint hover:bg-line'}`}
            >
              Rätt +{value}
            </button>
          </li>
        ))}
      </ul>

      <Button variant="primary" className="mt-3 min-h-14 w-full text-lg" disabled={!shown && Object.keys(marks).length === 0} onClick={done}>
        {Object.keys(marks).length ? 'Klar' : 'Ingen fick poäng'}
      </Button>
    </Screen>
  )
}
