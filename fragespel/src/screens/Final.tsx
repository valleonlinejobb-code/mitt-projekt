import { motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { Options } from '../components/Options'
import { Scoreboard } from '../components/Scoreboard'
import { Timer } from '../components/Timer'
import { Button, Screen } from '../components/ui'
import { TEAM_COLORS, finalMax, finishFinal, ranking, scores, undo, type Game } from '../lib/game'
import { play } from '../lib/sound'

export function FinalRound({ game, setGame }: { game: Game; setGame: (g: Game) => void }) {
  // Steg 0..n-1: varje lag satsar hemligt. Steg n: frågan och rättningen.
  const [i, setI] = useState(-1)
  const [ready, setReady] = useState(false)
  const [wagers, setWagers] = useState<Record<string, number>>({})
  const [draft, setDraft] = useState('')
  const [shown, setShown] = useState(false)
  const [marks, setMarks] = useState<Record<string, boolean>>({})
  const s = scores(game)
  const final = game.final!

  if (i === -1)
    return (
      <Screen className="justify-center text-center">
        <h1 className="font-display text-[clamp(3rem,14vw,5rem)] font-extrabold text-gold">Finalen</h1>
        <p className="mt-2 text-lg">Kategorin är <b>{final.category}</b>.</p>
        <p className="text-mute">Varje lag satsar i hemlighet innan frågan visas.</p>
        <div className="mt-6"><Scoreboard game={game} setGame={setGame} turn={false} /></div>
        <Button variant="primary" className="mt-6 min-h-14 text-lg" onClick={() => { play('double'); setI(0) }}>Börja satsa</Button>
        <Button variant="ghost" className="mt-2" onClick={() => setGame(undo(game))} disabled={!game.log.length}>Ångra senaste</Button>
      </Screen>
    )

  if (i < game.teams.length) {
    const t = game.teams[i]
    const max = finalMax(game, t.id)
    const n = Math.min(max, parseInt(draft, 10) || 0)
    return (
      <Screen className="justify-center text-center">
        <p className="text-mute">Ge mobilen till</p>
        <h1 className="font-display text-4xl font-extrabold break-words" style={{ color: TEAM_COLORS[t.color] }}>{t.name}</h1>
        {!ready ? (
          <Button variant="primary" className="mt-6 min-h-14" onClick={() => setReady(true)}>Vi är redo att satsa</Button>
        ) : (
          <>
            <p className="mt-3 text-mute">Ni har {s[t.id]} poäng och får satsa 0 till {max} på <b className="text-ivory">{final.category}</b>.</p>
            <input
              aria-label="Satsning"
              inputMode="numeric"
              autoFocus
              value={draft}
              placeholder="0"
              onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="mt-4 h-20 w-full rounded-2xl border border-line bg-panel-2 text-center font-display text-5xl font-extrabold outline-none focus:border-mute"
            />
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Button onClick={() => setDraft('0')}>Inget</Button>
              <Button onClick={() => setDraft(String(Math.floor(max / 2)))}>Hälften</Button>
              <Button onClick={() => setDraft(String(max))}>Allt</Button>
            </div>
            <Button
              variant="primary"
              className="mt-3 min-h-14"
              onClick={() => {
                setWagers({ ...wagers, [t.id]: n })
                setDraft('')
                setReady(false)
                setI(i + 1)
              }}
            >
              Lås satsningen ({n})
            </Button>
          </>
        )}
      </Screen>
    )
  }

  return (
    <Screen className="!max-w-3xl">
      <p className="text-center font-semibold">Final: {final.category}</p>
      <div className="flex flex-1 flex-col justify-center gap-5 py-6 text-center">
        <p className="font-display text-[clamp(1.6rem,6vw,2.8rem)] leading-tight font-bold text-balance">{final.q.q}</p>
        {final.options && <Options options={final.options} answer={final.q.a} shown={shown} onCorrect={() => setShown(true)} />}
        <Timer seconds={Math.max(60, game.settings.timer)} stopped={shown} />
        {shown ? (
          <motion.p initial={{ scale: 0.6 }} animate={{ scale: 1 }} data-testid="answer" className="mx-auto max-w-full rounded-2xl bg-gold px-6 py-3 font-display text-3xl font-extrabold break-words text-ink">
            {final.q.a}
          </motion.p>
        ) : (
          <>
            <p className="text-mute">Alla lag skriver ner sitt svar. Visa sedan det rätta.</p>
            <Button className="mx-auto" onClick={() => setShown(true)}>Visa svaret</Button>
          </>
        )}
      </div>
      {shown && (
        <>
          <p className="mb-2 text-center text-sm text-mute">Markera de lag som svarade rätt. De andra förlorar sin satsning.</p>
          <ul className="space-y-2">
            {game.teams.map((t) => (
              <li key={t.id}>
                <button
                  aria-pressed={!!marks[t.id]}
                  onClick={() => { setMarks({ ...marks, [t.id]: !marks[t.id] }); play(marks[t.id] ? 'wrong' : 'right') }}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 text-left font-semibold ${marks[t.id] ? 'bg-mint text-ink' : 'bg-panel text-ivory'}`}
                >
                  <span className="size-3 rounded-full" style={{ background: TEAM_COLORS[t.color] }} />
                  <span className="min-w-0 flex-1 truncate">{t.name}</span>
                  <span className="tabular-nums">{marks[t.id] ? `Rätt +${wagers[t.id] ?? 0}` : `Fel −${wagers[t.id] ?? 0}`}</span>
                </button>
              </li>
            ))}
          </ul>
          <Button variant="primary" className="mt-3 min-h-14 w-full text-lg" onClick={() => { play('win'); setGame(finishFinal(game, marks, wagers)) }}>
            Visa vinnaren
          </Button>
        </>
      )}
    </Screen>
  )
}

function Confetti() {
  const bits = useMemo(
    () => Array.from({ length: 70 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 1.2,
      dur: 2.4 + Math.random() * 2,
      color: TEAM_COLORS[i % TEAM_COLORS.length],
      spin: (Math.random() - 0.5) * 900,
    })),
    [],
  )
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden motion-reduce:hidden">
      {bits.map((b, i) => (
        <motion.span
          key={i}
          className="absolute top-0 h-3 w-2 rounded-sm"
          style={{ left: `${b.left}%`, background: b.color }}
          initial={{ y: -30, opacity: 1 }}
          animate={{ y: '105dvh', rotate: b.spin, opacity: [1, 1, 0] }}
          transition={{ duration: b.dur, delay: b.delay, ease: 'easeIn' }}
        />
      ))}
    </div>
  )
}

export function Winner({ game, setGame, onAgain, onHome }: { game: Game; setGame: (g: Game) => void; onAgain: () => void; onHome: () => void }) {
  const list = ranking(game)
  const winners = list.filter((x) => x.place === 1)
  useEffect(() => play('win'), [])
  return (
    <Screen className="text-center">
      <Confetti />
      <div className="flex flex-1 flex-col justify-center">
        <p className="text-mute">{winners.length > 1 ? 'Oavgjort mellan' : 'Vinnare'}</p>
        <motion.h1
          initial={{ scale: 0.4 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 12 }}
          data-testid="winner"
          className="font-display text-[clamp(2.6rem,12vw,5rem)] leading-tight font-extrabold break-words text-gold"
        >
          {winners.map((x) => x.team.name).join(' och ')}
        </motion.h1>
        <ol className="mt-6 space-y-2">
          {list.map((x) => (
            <li key={x.team.id} className="flex items-center gap-3 rounded-2xl bg-panel px-4 py-3 text-left">
              <span className="w-6 font-display text-xl font-extrabold text-mute">{x.place}</span>
              <span className="min-w-0 flex-1">
                <b className="block truncate" style={{ color: TEAM_COLORS[x.team.color] }}>{x.team.name}</b>
                {x.team.members.length > 0 && <span className="block text-sm text-mute">{x.team.members.join(', ')}</span>}
              </span>
              <span className="font-display text-2xl font-extrabold tabular-nums">{x.score}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-6 grid gap-2">
        <Button variant="primary" className="min-h-14 text-lg" onClick={onAgain}>Spela igen med nya frågor</Button>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => setGame(undo(game))} disabled={!game.log.length}>Ångra senaste</Button>
          <Button onClick={onHome}>Till start</Button>
        </div>
      </div>
    </Screen>
  )
}
