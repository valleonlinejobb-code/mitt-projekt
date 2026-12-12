import { useCallback, useEffect, useRef, useState } from 'react'
import { CANVAS, INK_BUDGET, clipToInk, dist, simplify, strokeLength, type Pt, type Stroke, type StrokeMode } from '../lib/game'

const BG = '#14111a'
const LINE = 7 // linjebredd i ritytans enheter (0–1000)

export type Draft = Pt[][]

type Props = {
  /** Alla färdiga streck från tidigare turer. */
  strokes: Stroke[]
  /** Färg per spelare-id. */
  colors: Record<string, string>
  /** Pågående tur. Utan detta går det inte att rita (ren visning). */
  turn?: { by: string; color: string; mode: StrokeMode }
  draft?: Draft
  onDraft?: (d: Draft) => void
  /** 0–1: hur mycket av alla streck som visas, för uppspelning. */
  fraction?: number
  className?: string
  label: string
}

/**
 * Kvadratisk rityta. Strecken sparas i ett fast koordinatsystem (0–1000),
 * så en teckning ser likadan ut på alla skärmar och kan spelas upp igen.
 */
export function Canvas({ strokes, colors, turn, draft = [], onDraft, fraction = 1, className, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef<Pt[] | null>(null)
  const size = useRef(0)

  const paint = useCallback(() => {
    const cv = ref.current
    if (!cv || !size.current) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const k = size.current / CANVAS
    ctx.setTransform(window.devicePixelRatio || 1, 0, 0, window.devicePixelRatio || 1, 0, 0)
    ctx.clearRect(0, 0, size.current, size.current)
    ctx.fillStyle = BG
    ctx.fillRect(0, 0, size.current, size.current)

    // diskret prickrutnät
    ctx.fillStyle = 'rgba(255,255,255,0.05)'
    for (let x = 1; x < 10; x++) for (let y = 1; y < 10; y++) ctx.fillRect((x * size.current) / 10 - 1, (y * size.current) / 10 - 1, 2, 2)

    const draw = (pts: readonly Pt[], color: string, upTo = Infinity) => {
      if (!pts.length) return
      ctx.strokeStyle = color
      ctx.fillStyle = color
      ctx.shadowColor = color
      ctx.shadowBlur = 9
      ctx.lineWidth = LINE * k
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      if (pts.length === 1) {
        ctx.beginPath()
        ctx.arc(pts[0][0] * k, pts[0][1] * k, (LINE * k) / 2, 0, Math.PI * 2)
        ctx.fill()
        return
      }
      ctx.beginPath()
      ctx.moveTo(pts[0][0] * k, pts[0][1] * k)
      let used = 0
      for (let i = 1; i < pts.length - 1; i++) {
        const d = dist(pts[i - 1], pts[i])
        if (used + d > upTo) {
          const f = (upTo - used) / (d || 1)
          ctx.lineTo((pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f) * k, (pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f) * k)
          ctx.stroke()
          return
        }
        used += d
        // mjuk kurva genom mittpunkterna
        const mx = (pts[i][0] + pts[i + 1][0]) / 2
        const my = (pts[i][1] + pts[i + 1][1]) / 2
        ctx.quadraticCurveTo(pts[i][0] * k, pts[i][1] * k, mx * k, my * k)
      }
      const last = pts[pts.length - 1]
      ctx.lineTo(last[0] * k, last[1] * k)
      ctx.stroke()
    }

    const total = strokes.reduce((n, s) => n + strokeLength(s.pts), 0) || 1
    let budget = fraction >= 1 ? Infinity : total * fraction
    for (const s of strokes) {
      if (budget <= 0) break
      draw(s.pts, colors[s.by] ?? '#fff', budget)
      budget -= strokeLength(s.pts)
    }
    if (turn) {
      for (const pts of draft) draw(pts, turn.color)
      if (live.current) draw(live.current, turn.color)
    }
    ctx.shadowBlur = 0
  }, [strokes, colors, turn, draft, fraction])

  // Anpassa till elementets storlek och skärmens pixeltäthet
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const fit = () => {
      const w = Math.round(cv.getBoundingClientRect().width)
      if (!w) return
      const dpr = window.devicePixelRatio || 1
      size.current = w
      cv.width = Math.round(w * dpr)
      cv.height = Math.round(w * dpr)
      paint()
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(cv)
    return () => ro.disconnect()
  }, [paint])

  useEffect(paint, [paint])

  const toLogical = (e: React.PointerEvent): Pt => {
    const r = ref.current!.getBoundingClientRect()
    return [Math.min(Math.max(((e.clientX - r.left) / r.width) * CANVAS, 0), CANVAS), Math.min(Math.max(((e.clientY - r.top) / r.height) * CANVAS, 0), CANVAS)]
  }

  const inkLeft = () => (turn?.mode === 'ink' ? INK_BUDGET - draft.reduce((n, p) => n + strokeLength(p), 0) : Infinity)
  const canStart = () => !!turn && !!onDraft && (turn.mode === 'ink' ? inkLeft() > 8 : draft.length === 0)

  const down = (e: React.PointerEvent) => {
    if (!canStart()) return
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    live.current = [toLogical(e)]
    paint()
  }
  const move = (e: React.PointerEvent) => {
    const pts = live.current
    if (!pts) return
    const p = toLogical(e)
    if (dist(pts[pts.length - 1], p) < 2) return
    const left = inkLeft()
    if (left !== Infinity) {
      const used = strokeLength(pts)
      if (used >= left) return
      const clipped = clipToInk([pts[pts.length - 1], p], left - used)
      if (clipped.length > 1) pts.push(clipped[clipped.length - 1])
    } else pts.push(p)
    paint()
  }
  const up = () => {
    const pts = live.current
    live.current = null
    if (pts && onDraft) {
      const s = simplify(pts)
      onDraft([...draft, s.length === 1 ? [s[0], s[0]] : s])
    }
    paint()
  }

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      data-strokes={strokes.length}
      data-draft={draft.length}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      className={`aspect-square w-full touch-none rounded-3xl border border-line select-none ${className ?? ''}`}
      style={{ background: BG }}
    />
  )
}

/** Spelar upp en teckning streck för streck. fraction går från 0 till 1. */
export function useReplay(ms = 4500) {
  const [fraction, setFraction] = useState(1)
  const raf = useRef(0)
  const play = useCallback(() => {
    cancelAnimationFrame(raf.current)
    const start = performance.now()
    const tick = (now: number) => {
      const f = Math.min((now - start) / ms, 1)
      setFraction(f)
      if (f < 1) raf.current = requestAnimationFrame(tick)
    }
    setFraction(0)
    raf.current = requestAnimationFrame(tick)
  }, [ms])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  return { fraction, play }
}

export function InkBar({ draft }: { draft: Draft }) {
  const used = Math.min(draft.reduce((n, p) => n + strokeLength(p), 0), INK_BUDGET)
  const pct = Math.round(((INK_BUDGET - used) / INK_BUDGET) * 100)
  return (
    <div className="flex items-center gap-3 text-xs text-mute" aria-label={`Bläck kvar: ${pct} procent`}>
      <span>Bläck</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-panel-2">
        <div className="h-full rounded-full bg-brass transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-9 text-right tabular-nums">{pct} %</span>
    </div>
  )
}
