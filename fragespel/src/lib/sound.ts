// Små pip med WebAudio, inga ljudfiler.
let enabled = true
let ctx: AudioContext | null = null

export function setSound(on: boolean) {
  enabled = on
}

type Kind = 'tap' | 'right' | 'wrong' | 'time' | 'double' | 'win' | 'tick'

const NOTES: Record<Kind, [number, number, OscillatorType][]> = {
  tap: [[420, 0.04, 'sine']],
  tick: [[900, 0.05, 'square']],
  right: [[523, 0.1, 'triangle'], [659, 0.1, 'triangle'], [784, 0.22, 'triangle']],
  wrong: [[180, 0.18, 'sawtooth'], [130, 0.28, 'sawtooth']],
  time: [[220, 0.5, 'square']],
  double: [[392, 0.12, 'square'], [392, 0.12, 'square'], [587, 0.3, 'square']],
  win: [[523, 0.13, 'triangle'], [523, 0.13, 'triangle'], [659, 0.13, 'triangle'], [784, 0.25, 'triangle'], [659, 0.13, 'triangle'], [1047, 0.5, 'triangle']],
}

export function play(kind: Kind) {
  if (!enabled) return
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
    let t = ctx.currentTime
    for (const [freq, dur, type] of NOTES[kind]) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = type
      o.frequency.value = freq
      g.gain.setValueAtTime(kind === 'tap' ? 0.03 : 0.09, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + dur)
      o.connect(g).connect(ctx.destination)
      o.start(t)
      o.stop(t + dur)
      t += dur * 0.85
    }
  } catch {
    // Inget ljud i den här webbläsaren
  }
}
