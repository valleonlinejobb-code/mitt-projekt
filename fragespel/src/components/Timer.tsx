import { useEffect, useState } from 'react'
import { play } from '../lib/sound'
import { cx } from './ui'

export function Timer({ seconds, stopped }: { seconds: number; stopped: boolean }) {
  const [left, setLeft] = useState(seconds)
  const [run, setRun] = useState(0)
  useEffect(() => {
    if (stopped) return
    const end = Date.now() + seconds * 1000
    let last = seconds
    const id = window.setInterval(() => {
      const n = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      if (n === last) return
      last = n
      setLeft(n)
      if (n === 0) {
        play('time')
        window.clearInterval(id)
      } else if (n <= 5) play('tick')
    }, 100)
    setLeft(seconds)
    return () => window.clearInterval(id)
  }, [seconds, stopped, run])

  if (stopped) return null
  return (
    <button onClick={() => setRun((r) => r + 1)} aria-label={`${left} sekunder kvar. Starta om klockan`} className="mx-auto block w-full max-w-md">
      <span className="block h-2 overflow-hidden rounded-full bg-panel-2">
        <span
          className={cx('block h-full rounded-full transition-[width] duration-1000 ease-linear', left <= 5 ? 'bg-signal' : 'bg-gold')}
          style={{ width: `${(Math.max(0, left - 1) / seconds) * 100}%` }}
        />
      </span>
      <span className={cx('mt-1 block text-sm tabular-nums', left <= 5 ? 'text-signal' : 'text-mute')}>
        {left === 0 ? 'Tiden är slut. Tryck för att starta om.' : `${left} s`}
      </span>
    </button>
  )
}
