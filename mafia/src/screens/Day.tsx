import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Button, Screen, cx } from '../components/ui'
import { feedback } from '../lib/feedback'
import { roleOf, tally, type Player, type RoleDef, type Roles, type Stats, type Winner } from '../lib/game'
import { Hat } from './Setup'

const nameIn = (players: Player[]) => (id: string) => players.find((p) => p.id === id)?.name ?? '?'

/** Morgon: vem försvann i natt? Sedan diskussion och röstning. */
export function Morning({
  players,
  roles,
  defs,
  alive,
  killed,
  revealRoles,
  night,
  onContinue,
}: {
  players: Player[]
  roles: Roles
  defs: RoleDef[]
  alive: string[]
  killed: string | null
  revealRoles: boolean
  night: number
  onContinue: () => void
}) {
  const name = nameIn(players)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => {
      setShown(true)
      feedback(killed ? 'lose' : 'win')
    }, 1200)
    return () => clearTimeout(t)
  }, [killed])
  return (
    <Screen>
      <section className="flex flex-1 flex-col items-center justify-center text-center">
        <p className="text-xs font-semibold tracking-[0.14em] text-mute uppercase">Morgon efter natt {night}</p>
        <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight">Alla vaknar</h1>
        <div className="mt-8 grid min-h-44 place-items-center">
          {!shown ? (
            <motion.span animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity }} className="text-mute">
              Vad hände i natt …
            </motion.span>
          ) : killed ? (
            <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center" data-testid="morning-killed">
              <span className="font-display text-5xl font-extrabold text-signal">{name(killed)}</span>
              <span className="mt-2 text-xl">hittades död</span>
              {revealRoles && <span className="mt-3 rounded-full bg-panel-2 px-3 py-1 text-sm text-mute">Var {roleOf(defs, roles[killed]).name.toLowerCase()}</span>}
            </motion.div>
          ) : (
            <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center" data-testid="morning-safe">
              <span className="font-display text-4xl font-extrabold text-brass">Ingen dog i natt</span>
              <span className="mt-2 max-w-xs text-mute">Maffian missade, eller så räddades någon.</span>
            </motion.div>
          )}
        </div>
        {shown && <p className="mt-4 text-sm text-mute">{alive.length} kvar i staden</p>}
      </section>
      <Button variant="primary" className="h-16 w-full text-lg" disabled={!shown} onClick={onContinue}>
        {shown ? 'Diskutera och rösta' : 'Väntar …'}
      </Button>
    </Screen>
  )
}

/** Resultatet av dagens omröstning. */
export function Out({
  players,
  roles,
  defs,
  votes,
  outId,
  revealRoles,
  onContinue,
}: {
  players: Player[]
  roles: Roles
  defs: RoleDef[]
  votes: Record<string, string>
  outId: string | null
  revealRoles: boolean
  onContinue: () => void
}) {
  const name = nameIn(players)
  const counts = tally(votes)
  return (
    <Screen>
      <section className="flex flex-1 flex-col items-center justify-center text-center">
        {outId ? (
          <>
            <p className="text-xs font-semibold tracking-[0.14em] text-mute uppercase">Staden har talat</p>
            <h1 className="mt-2 font-display text-5xl font-extrabold tracking-tight text-balance" data-testid="out-name">
              {name(outId)}
            </h1>
            <p className="mt-1 text-mute">{counts[outId] ?? 0} röster</p>
            {revealRoles ? (
              <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.6 }} className={cx('mt-8 rounded-3xl px-7 py-5 font-display text-3xl font-extrabold', roleOf(defs, roles[outId]).team === 'mafia' ? 'bg-signal/15 text-signal' : 'bg-brass/15 text-brass')}>
                {roleOf(defs, roles[outId]).id === 'mafia' ? 'Var maffia!' : `Var ${roleOf(defs, roles[outId]).name.toLowerCase()}${roleOf(defs, roles[outId]).team === 'mafia' ? ' (i maffian)' : ''}`}
              </motion.div>
            ) : (
              <p className="mt-8 text-mute">Rollen hålls hemlig.</p>
            )}
          </>
        ) : (
          <>
            <h1 className="font-display text-4xl font-extrabold">Ingen röstades ut</h1>
            <p className="mt-2 text-mute">Omröstningen blev oavgjord igen. Natten faller.</p>
          </>
        )}
      </section>
      <Button variant="primary" className="h-16 w-full text-lg" onClick={onContinue}>
        Fortsätt
      </Button>
    </Screen>
  )
}

export function Result({
  players,
  roles,
  defs,
  winner,
  stats,
  onNext,
  onHome,
}: {
  players: Player[]
  roles: Roles
  defs: RoleDef[]
  winner: Winner
  stats: Stats
  onNext: () => void
  onHome: () => void
}) {
  const townWon = winner === 'town'
  useEffect(() => feedback(townWon ? 'win' : 'lose'), [townWon])
  const standings = [...players].sort((a, b) => (stats[b.name]?.wins ?? 0) - (stats[a.name]?.wins ?? 0))
  return (
    <Screen>
      <section className="mt-2 rounded-[32px] border border-line bg-panel p-6 text-center">
        <Hat className={cx('mx-auto size-14', townWon ? 'text-brass' : 'text-signal')} />
        <motion.h1 initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className={cx('mt-3 font-display text-5xl font-extrabold tracking-tight', townWon ? 'text-ivory' : 'text-signal')}>
          {townWon ? 'Staden vinner' : 'Maffian vinner'}
        </motion.h1>
        <p className="mt-2 text-mute">{townWon ? 'Hela maffian är avslöjad.' : 'Maffian är lika många som staden.'}</p>
      </section>

      <section className="mt-6">
        <h2 className="mb-2 text-xs font-semibold tracking-[0.14em] text-mute uppercase">Så var rollerna</h2>
        <ul className="space-y-1.5">
          {players.map((p) => (
            <li key={p.id} className="flex items-center justify-between rounded-2xl bg-panel px-4 py-2.5">
              <span className="font-medium">{p.name}</span>
              <span className={cx('text-sm', roleOf(defs, roles[p.id]).team === 'mafia' ? 'text-signal' : 'text-mute')} data-testid={`role-${p.name}`}>
                {roleOf(defs, roles[p.id]).name}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6">
        <h2 className="mb-2 text-xs font-semibold tracking-[0.14em] text-mute uppercase">Vinster</h2>
        <ol className="space-y-1.5">
          {standings.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3 rounded-2xl bg-panel px-4 py-2.5">
              <span className="w-5 text-sm text-mute tabular-nums">{i + 1}</span>
              <span className="flex-1 truncate font-medium">{p.name}</span>
              <span className="font-display text-lg font-bold tabular-nums">{stats[p.name]?.wins ?? 0}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-8 grid grid-cols-[auto_1fr] gap-2">
        <Button className="h-16" onClick={onHome}>
          Ändra
        </Button>
        <Button variant="primary" className="h-16 text-lg" onClick={onNext}>
          Nytt spel
        </Button>
      </div>
    </Screen>
  )
}
