import { useState } from 'react'
import { play } from '../lib/sound'
import { cx } from './ui'

/** Svarsalternativ. Ett tryck visar om det var rätt; poängen delar spelledaren ut som vanligt. */
export function Options({ options, answer, shown, onCorrect }: { options: string[]; answer: string; shown: boolean; onCorrect: () => void }) {
  const [tried, setTried] = useState<string[]>([])
  return (
    <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Svarsalternativ">
      {options.map((o, i) => {
        const right = o === answer
        const green = right && (shown || tried.includes(o))
        const red = !right && tried.includes(o)
        return (
          <button
            key={o}
            onClick={() => {
              if (!tried.includes(o)) play(right ? 'right' : 'wrong')
              setTried((t) => [...t, o])
              if (right) onCorrect()
            }}
            className={cx(
              'flex min-h-14 items-center gap-3 rounded-2xl border-2 px-3 py-2 text-left text-lg font-semibold',
              green ? 'border-mint bg-mint text-ink' : red ? 'border-signal bg-signal/15 text-signal' : 'border-line bg-panel hover:bg-panel-2',
              shown && !right && !red && 'opacity-45',
            )}
          >
            <span className={cx('grid size-8 shrink-0 place-items-center rounded-lg font-display font-extrabold', green ? 'bg-ink/15' : 'bg-panel-2 text-gold')}>
              {'ABCD'[i]}
            </span>
            <span className="min-w-0 break-words">{o}</span>
          </button>
        )
      })}
    </div>
  )
}
