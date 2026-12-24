import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { TEAM_COLORS, adjust, scores, type Game } from '../lib/game'
import { Button, Sheet, cx } from './ui'

/** Lagens poäng. Tryck på ett lag för att dela ut eller ta bort valfria poäng. */
export function Scoreboard({ game, setGame, turn = true }: { game: Game; setGame: (g: Game) => void; turn?: boolean }) {
  const [editId, setEditId] = useState<string | null>(null)
  const [amount, setAmount] = useState('100')
  const s = scores(game)
  const team = game.teams.find((t) => t.id === editId)
  const n = Math.abs(parseInt(amount, 10) || 0)
  return (
    <>
      <ul className="flex flex-wrap justify-center gap-2" aria-label="Poäng">
        {game.teams.map((t, i) => (
          <li key={t.id} className="min-w-[6.5rem] flex-1 sm:max-w-52">
            <button
              onClick={() => setEditId(t.id)}
              aria-label={`${t.name}, ${s[t.id]} poäng. Ändra`}
              className={cx('w-full rounded-2xl border-2 bg-panel px-2 py-2 text-center transition', turn && i === game.chooser ? '' : 'border-transparent')}
              style={turn && i === game.chooser ? { borderColor: TEAM_COLORS[t.color] } : undefined}
            >
              <span className="block truncate text-xs font-semibold" style={{ color: TEAM_COLORS[t.color] }}>{t.name}</span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={s[t.id]}
                  initial={{ y: 10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -10, opacity: 0 }}
                  className="block font-display text-2xl font-extrabold tabular-nums"
                >
                  {s[t.id]}
                </motion.span>
              </AnimatePresence>
            </button>
          </li>
        ))}
      </ul>
      <Sheet open={!!team} onClose={() => setEditId(null)} title={team ? `${team.name}: ${s[team.id]} poäng` : ''}>
        {team && (
          <>
            {team.members.length > 0 && <p className="mb-2 text-sm text-mute">{team.members.join(', ')}</p>}
            <label htmlFor="pts" className="text-sm text-mute">Hur många poäng?</label>
            <input
              id="pts"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="mt-1 h-14 w-full rounded-2xl border border-line bg-panel-2 px-4 text-center font-display text-2xl font-bold outline-none focus:border-mute"
            />
            <div className="mt-2 grid grid-cols-4 gap-2">
              {[50, 100, 200, 500].map((v) => (
                <Button key={v} className="px-0" onClick={() => setAmount(String(v))}>{v}</Button>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button variant="danger" disabled={!n} onClick={() => { setGame(adjust(game, team.id, -n)); setEditId(null) }}>Ta bort {n}</Button>
              <Button variant="primary" disabled={!n} onClick={() => { setGame(adjust(game, team.id, n)); setEditId(null) }}>Ge {n}</Button>
            </div>
          </>
        )}
      </Sheet>
    </>
  )
}
