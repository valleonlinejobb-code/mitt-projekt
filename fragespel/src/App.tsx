import { AnimatePresence } from 'motion/react'
import { useCallback, useEffect, useState } from 'react'
import { advance, createGame, type Game } from './lib/game'
import { setSound } from './lib/sound'
import { loadSession, loadStored, saveSession, saveStored, type Saved } from './lib/storage'
import { useCloudSync } from './lib/useCloudSync'
import { Board } from './screens/Board'
import { Editor } from './screens/Editor'
import { FinalRound, Winner } from './screens/Final'
import { Setup } from './screens/Setup'

export default function App() {
  const [stored] = useState(loadStored)
  const [data, setData] = useState<Saved>(stored.data)
  const [game, setGame] = useState<Game | null>(loadSession)
  const [editing, setEditing] = useState(false)
  const status = useCloudSync({
    data,
    initialSavedAt: stored.savedAt,
    onRemote: (remote, at) => {
      setData(remote)
      saveStored(remote, at)
    },
  })
  useEffect(() => saveSession(game), [game])
  useEffect(() => setSound(data.settings.sound), [data.settings.sound])
  const update = useCallback((patch: Partial<Saved>) => setData((d) => ({ ...d, ...patch })), [])

  const start = () => {
    const teams = data.teams.map((t, i) => ({ ...t, name: t.name.trim() || `Lag ${i + 1}` }))
    const g = createGame(teams, data.settings, data.library, data.recent)
    if (!g) return false
    setGame(advance(g))
    const ids = g.boards.flatMap((b) => b.cells.map((c) => c.q.id))
    update({ teams, recent: [...data.recent, ...ids, ...(g.final ? [g.final.q.id] : [])].slice(-500) })
    return true
  }

  const screen = editing ? 'editor' : !game ? 'setup' : game.phase
  return (
    <AnimatePresence mode="wait" initial={false}>
      {screen === 'editor' ? (
        <Editor key="editor" library={data.library} onChange={(library) => update({ library })} onBack={() => setEditing(false)} />
      ) : screen === 'setup' ? (
        <Setup key="setup" data={data} update={update} onStart={start} onEdit={() => setEditing(true)} status={status} />
      ) : screen === 'board' ? (
        <Board key="board" game={game!} setGame={setGame} onQuit={() => setGame(null)} />
      ) : screen === 'final' ? (
        <FinalRound key="final" game={game!} setGame={setGame} />
      ) : (
        <Winner
          key="over"
          game={game!}
          setGame={setGame}
          onAgain={() => {
            if (!start()) setGame(null)
          }}
          onHome={() => setGame(null)}
        />
      )}
    </AnimatePresence>
  )
}
