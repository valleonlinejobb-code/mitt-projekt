import { motion } from 'motion/react'
import { useState } from 'react'
import { Button, Screen, cx } from '../components/ui'
import { roleOf, type NightPicks, type Player, type RoleDef, type Roles } from '../lib/game'

/**
 * En spelares nattur. Alla levande får mobilen, även de utan förmåga,
 * så ingen kan se vem som har en roll på hur länge mobilen är borta.
 */
export function Night({
  players,
  roles,
  defs,
  alive,
  actorId,
  step,
  total,
  night,
  picks,
  onAct,
  onAbort,
}: {
  players: Player[]
  roles: Roles
  defs: RoleDef[]
  alive: string[]
  actorId: string
  step: number
  total: number
  night: number
  picks: NightPicks
  onAct: (target: string | null) => void
  onAbort: () => void
}) {
  const [stage, setStage] = useState<'pass' | 'act' | 'result'>('pass')
  const [choice, setChoice] = useState<string | null>(null)
  const actor = players.find((p) => p.id === actorId)!
  const def = roleOf(defs, roles[actorId])
  const kind = def.ability
  const teamOf = (id: string) => roleOf(defs, roles[id]).team
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? '?'
  const living = players.filter((p) => alive.includes(p.id))

  // vem man kan välja
  const candidates =
    kind === 'kill' ? living.filter((p) => teamOf(p.id) !== 'mafia') : kind === 'save' ? living : living.filter((p) => p.id !== actorId)

  const title: Record<typeof kind, string> = {
    kill: 'Vem ska försvinna i natt?',
    save: 'Vem vill du rädda?',
    check: 'Vem vill du undersöka?',
    none: 'Du sover tungt',
  }
  const sub: Record<typeof kind, string> = {
    kill: 'Ni är flera: den som fått flest val av er tas. Lika lottas.',
    save: 'Du får rädda dig själv.',
    check: 'Du får veta om personen är i maffian.',
    none: 'Du har ingen förmåga i natt. Peka på någon, det spelar ingen roll, så att ingen ser vem som har en roll.',
  }
  const partnerPicks = kind === 'kill' ? Object.entries(picks.kills).filter(([id]) => id !== actorId) : []

  const confirm = () => {
    if (!choice) return
    if (kind === 'check') setStage('result')
    else onAct(choice)
  }

  const header = (
    <header className="flex items-center justify-between">
      <button onClick={onAbort} className="text-sm text-mute hover:text-ivory">
        Avbryt
      </button>
      <span className="text-sm text-mute tabular-nums">
        Natt {night} · {step + 1}/{total}
      </span>
    </header>
  )

  if (stage === 'pass')
    return (
      <Screen className="bg-[radial-gradient(40rem_30rem_at_50%_0%,rgb(70_60_140/0.25),transparent)]">
        {header}
        <section className="flex flex-1 flex-col items-center justify-center text-center">
          <p className="text-mute">Det är natt. Skicka mobilen till</p>
          <h1 className="mt-1 font-display text-5xl font-extrabold tracking-tight text-balance">{actor.name}</h1>
          <p className="mt-3 max-w-xs text-sm text-mute">Titta bort, alla andra.</p>
          <Button variant="primary" className="mt-10 h-16 w-full max-w-sm text-lg" onClick={() => setStage('act')}>
            Jag är {actor.name}
          </Button>
        </section>
      </Screen>
    )

  if (stage === 'result') {
    const target = choice!
    const isMafia = teamOf(target) === 'mafia'
    return (
      <Screen>
        {header}
        <section className="flex flex-1 flex-col items-center justify-center text-center">
          <p className="text-mute">Du undersökte</p>
          <h1 className="mt-1 font-display text-4xl font-extrabold">{nameOf(target)}</h1>
          <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={cx('mt-8 rounded-3xl px-8 py-6 font-display text-3xl font-extrabold', isMafia ? 'bg-signal/15 text-signal' : 'bg-brass/15 text-brass')} data-testid="police-result" data-mafia={isMafia}>
            {isMafia ? 'Är i maffian' : 'Är inte i maffian'}
          </motion.div>
        </section>
        <Button variant="primary" className="h-16 w-full text-lg" onClick={() => onAct(target)}>
          Klar, skicka vidare
        </Button>
      </Screen>
    )
  }

  return (
    <Screen>
      {header}
      <section className="mt-5">
        <p className={cx('text-xs font-semibold tracking-[0.14em] uppercase', def.team === 'mafia' ? 'text-signal' : 'text-brass')}>{def.name}</p>
        <h1 className="mt-1 font-display text-4xl font-extrabold tracking-tight text-balance">{title[kind]}</h1>
        <p className="mt-2 text-mute">{sub[kind]}</p>
        {partnerPicks.length > 0 && (
          <p className="mt-2 text-sm text-signal">
            {partnerPicks.map(([id, t]) => `${nameOf(id)} valde ${nameOf(t)}`).join(' · ')}
          </p>
        )}
      </section>
      <div className="mt-5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Välj spelare">
        {candidates.map((p) => (
          <button
            key={p.id}
            role="radio"
            aria-checked={choice === p.id}
            onClick={() => setChoice(p.id)}
            className={cx('rounded-2xl border p-4 text-left text-lg font-semibold transition-colors', choice === p.id ? 'border-signal/70 bg-signal/10' : 'border-line bg-panel')}
          >
            <span className="block truncate">{p.name}</span>
          </button>
        ))}
      </div>
      <div className="flex-1" />
      <Button variant="primary" className="mt-8 h-16 w-full text-lg" disabled={!choice} onClick={confirm}>
        {kind === 'check' ? 'Undersök' : 'Bekräfta'}
      </Button>
    </Screen>
  )
}
