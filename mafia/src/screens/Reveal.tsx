import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Button, Screen, cx } from '../components/ui'
import { feedback } from '../lib/feedback'
import { partnersOf, roleOf, type Player, type RoleDef, type Roles } from '../lib/game'
import { Hat } from './Setup'

export function RoleFace({ roles, defs, players, id }: { roles: Roles; defs: RoleDef[]; players: Player[]; id: string }) {
  const def = roleOf(defs, roles[id])
  const partners = partnersOf(roles, defs, id).map((x) => players.find((p) => p.id === x)?.name ?? '?')
  return (
    <>
      <span className="text-xs font-semibold tracking-[0.2em] text-mute uppercase">Din roll</span>
      <span className={cx('mt-3 font-display text-4xl font-extrabold tracking-tight', def.team === 'mafia' ? 'text-signal' : 'text-brass')} data-testid="secret-role" data-role={def.id}>
        {def.name}
      </span>
      <span className="mt-4 max-w-[16rem] text-sm text-mute">{def.text}</span>
      {partners.length > 0 && (
        <span className="mt-4 text-sm text-mute">
          Din maffiakompis: <span className="text-ivory">{partners.join(', ')}</span>
        </span>
      )}
    </>
  )
}

/** Hemlig rollvisning, en spelare i taget, med ett neutralt skicka-vidare-läge emellan. */
export function Reveal({
  players,
  roles,
  defs,
  startIndex = 0,
  onProgress,
  onDone,
  onAbort,
}: {
  players: Player[]
  roles: Roles
  defs: RoleDef[]
  startIndex?: number
  onProgress?: (i: number) => void
  onDone: () => void
  onAbort: () => void
}) {
  const [index, setIndex] = useState(Math.min(Math.max(startIndex, 0), players.length - 1))
  const [stage, setStage] = useState<'pass' | 'card'>('pass')
  const [revealed, setRevealed] = useState(false)
  const [seen, setSeen] = useState(false)
  const player = players[index]

  useEffect(() => {
    const hide = () => document.hidden && setRevealed(false)
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('blur', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('blur', hide)
    }
  }, [])

  const show = () => {
    if (revealed) return
    setRevealed(true)
    setSeen(true)
    feedback(roleOf(defs, roles[player.id]).team === 'mafia' ? 'impostor' : 'reveal')
  }
  const hide = () => setRevealed(false)
  const next = () => {
    setRevealed(false)
    setSeen(false)
    if (index + 1 >= players.length) onDone()
    else {
      setIndex(index + 1)
      onProgress?.(index + 1)
      setStage('pass')
    }
  }
  const mafia = revealed && roleOf(defs, roles[player.id]).team === 'mafia'

  return (
    <Screen className="no-select">
      <header className="flex items-center justify-between">
        <button onClick={onAbort} className="text-sm text-mute hover:text-ivory">
          Avbryt
        </button>
        <span className="text-sm text-mute tabular-nums">
          {index + 1}/{players.length}
        </span>
      </header>

      <AnimatePresence mode="wait">
        {stage === 'pass' ? (
          <motion.section key={`pass-${index}`} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.3 }} className="flex flex-1 flex-col items-center justify-center text-center">
            <p className="text-mute">Skicka mobilen till</p>
            <h1 className="mt-1 font-display text-5xl font-extrabold tracking-tight text-balance">{player.name}</h1>
            <p className="mt-3 max-w-xs text-sm text-mute">Se till att ingen annan tittar på skärmen.</p>
            <Button variant="primary" className="mt-10 h-16 w-full max-w-sm text-lg" onClick={() => setStage('card')}>
              Jag är {player.name}
            </Button>
          </motion.section>
        ) : (
          <motion.section key={`card-${index}`} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="flex flex-1 flex-col items-center justify-center">
            <p className="mb-4 text-mute">{player.name}, håll fingret på kortet</p>
            <div className="w-full max-w-sm [perspective:1200px]">
              <motion.button
                aria-label={revealed ? 'Dölj min roll' : 'Visa min roll'}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
                  show()
                }}
                onPointerUp={hide}
                onPointerCancel={hide}
                onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && show()}
                onKeyUp={hide}
                animate={{ rotateY: revealed ? 180 : 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                style={{ transformStyle: 'preserve-3d' }}
                className="relative block aspect-[3/4] w-full touch-none"
              >
                <div className="absolute inset-0 flex flex-col items-center justify-center rounded-[32px] border border-line bg-panel shadow-[0_30px_60px_-25px_rgb(0_0_0/0.8)]" style={{ backfaceVisibility: 'hidden' }}>
                  <div className="absolute inset-3 rounded-[24px] border border-dashed border-line" />
                  <Hat className="size-20 text-ivory/80" />
                  <span className="mt-5 font-display text-xl font-bold">Håll för att visa</span>
                  <span className="mt-1 text-sm text-mute">Släpp för att dölja</span>
                </div>
                <div className={cx('absolute inset-0 flex flex-col items-center justify-center rounded-[32px] border p-6 text-center', mafia ? 'border-signal/60 bg-[#2a1214]' : 'border-brass/40 bg-[#221d14]')} style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
                  {revealed && <RoleFace roles={roles} defs={defs} players={players} id={player.id} />}
                </div>
              </motion.button>
            </div>
            <div className="mt-8 h-16 w-full max-w-sm">
              <AnimatePresence>
                {seen && !revealed && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                    <Button variant="primary" className="h-16 w-full text-lg" onClick={next}>
                      {index + 1 >= players.length ? 'Alla har sett – natten börjar' : 'Klar, skicka vidare'}
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </Screen>
  )
}
