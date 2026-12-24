import { motion } from 'motion/react'
import { useState } from 'react'
import { Scoreboard } from '../components/Scoreboard'
import { Button, Screen, Sheet } from '../components/ui'
import { TEAM_COLORS, cellKey, undo, type Cell, type Game } from '../lib/game'
import { play } from '../lib/sound'
import { Question } from './Question'

export function Board({ game, setGame, onQuit }: { game: Game; setGame: (g: Game) => void; onQuit: () => void }) {
  const [open, setOpen] = useState<Cell | null>(null)
  const [quit, setQuit] = useState(false)
  const board = game.boards[game.round]
  const chooser = game.teams[game.chooser]

  if (open)
    return (
      <Question
        game={game}
        setGame={setGame}
        cell={open}
        category={board.categories[open.cat].name}
        onClose={() => setOpen(null)}
      />
    )

  return (
    <Screen className="!h-dvh !min-h-[32rem] !max-w-6xl !px-2 sm:!px-4">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" className="px-3" onClick={() => setQuit(true)}>Avsluta</Button>
        <p className="min-w-0 text-center text-sm text-mute">
          {game.boards.length > 1 && <span className="block">Rond {game.round + 1} av {game.boards.length}</span>}
          <b style={{ color: TEAM_COLORS[chooser.color] }}>{chooser.name}</b> väljer
        </p>
        <Button variant="ghost" className="px-3" disabled={!game.log.length} onClick={() => setGame(undo(game))}>Ångra</Button>
      </div>

      <div
        className="my-2 grid min-h-0 flex-1 gap-1.5 sm:gap-2.5"
        style={{
          gridTemplateColumns: `repeat(${board.categories.length}, minmax(0, 1fr))`,
          gridTemplateRows: `auto repeat(${board.rows}, minmax(0, 7rem))`,
          alignContent: 'center',
        }}
      >
        {board.categories.map((c) => (
          <h2
            key={c.id}
            lang="sv"
            className="flex min-h-14 items-center justify-center rounded-lg bg-panel-2 px-1 py-2 text-center font-display text-[clamp(0.68rem,2.4vw,1.25rem)] leading-tight font-extrabold break-words hyphens-auto sm:rounded-xl"
          >
            {c.name}
          </h2>
        ))}
        {Array.from({ length: board.rows }).flatMap((_, row) =>
          board.categories.map((c, cat) => {
            const cell = board.cells.find((x) => x.cat === cat && x.row === row)
            if (!cell) return <span key={`${c.id}-${row}`} />
            const done = game.used.includes(cellKey(game.round, cell))
            return (
              <motion.button
                key={cellKey(game.round, cell)}
                initial={{ opacity: 0.4, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: (cat + row) * 0.025 }}
                disabled={done}
                aria-label={`${c.name} ${cell.value}${done ? ', spelad' : ''}`}
                onClick={() => {
                  play(cell.double ? 'double' : 'tap')
                  setOpen(cell)
                }}
                className={
                  done
                    ? 'rounded-lg border border-line/50 sm:rounded-xl'
                    : 'tile rounded-lg font-display text-[clamp(1.05rem,4.6vw,2.6rem)] font-extrabold tabular-nums sm:rounded-xl'
                }
              >
                {done ? '' : cell.value}
              </motion.button>
            )
          }),
        )}
      </div>

      <Scoreboard game={game} setGame={setGame} />

      <Sheet open={quit} onClose={() => setQuit(false)} title="Avsluta spelet?">
        <p className="text-mute">Poängen försvinner. Lag, inställningar och frågor finns kvar.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setQuit(false)}>Fortsätt spela</Button>
          <Button variant="danger" onClick={onQuit}>Avsluta</Button>
        </div>
      </Sheet>
    </Screen>
  )
}
