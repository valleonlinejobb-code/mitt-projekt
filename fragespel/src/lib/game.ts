import { BANK } from '../data/bank'

export type Question = {
  id: string
  level: number
  q: string
  a: string
  /** Felaktiga svarsalternativ. Frågor med minst ett kan ställas som alternativfråga. */
  wrong?: string[]
  /** Visa alltid alternativen, oavsett inställningen. */
  always?: boolean
}
export type Category = { id: string; name: string; custom?: boolean; questions: Question[] }

/** Användarens ändringar ovanpå den inbyggda banken. */
export type Library = {
  custom: Category[]
  /** Inbyggda kategorier som ändrats: hela kategorin ersätts. */
  edits: Record<string, Category>
}

export type Team = { id: string; name: string; color: number; members: string[] }

export type Settings = {
  cats: number
  rows: number
  step: number
  rounds: 1 | 2
  minus: boolean
  double: boolean
  final: boolean
  timer: number
  /** Hur många frågor som lottas till alternativfrågor. */
  choices: Choices
  sound: boolean
  /** Valda kategorier. Tom lista = slumpa. */
  picked: string[]
}

export type Choices = 'off' | 'some' | 'half' | 'all'
export const CHOICE_SHARE: Record<Choices, number> = { off: 0, some: 0.25, half: 0.5, all: 1 }

export const DEFAULT_SETTINGS: Settings = {
  cats: 5, rows: 5, step: 100, rounds: 1, minus: true, double: true, final: true, timer: 30, choices: 'some', sound: true, picked: [],
}

export const TEAM_COLORS = ['#ffc94a', '#ff6f61', '#5fdba7', '#6cc4ff', '#d59bff', '#ff9ecb', '#ffa04d', '#c6e65a']
export const MAX_TEAMS = 8

export const newId = () => Math.random().toString(36).slice(2, 9)

const isTrueFalse = (a: string) => a === 'Sant' || a === 'Falskt'

export const builtinCategories = (): Category[] =>
  BANK.map((c) => ({
    id: c.id,
    name: c.name,
    questions: c.rows.map(([level, q, a, wrong], i) => ({
      id: `${c.id}-${i}`, level, q, a, wrong: wrong.split('|'), ...(isTrueFalse(a) ? { always: true } : {}),
    })),
  }))

export function allCategories(lib: Library): Category[] {
  return [...builtinCategories().map((c) => lib.edits[c.id] ?? c), ...lib.custom]
}

export const wrongOf = (q: Question) =>
  [...new Set((q.wrong ?? []).map((w) => w.trim()))].filter((w) => w !== '' && w.toLowerCase() !== q.a.trim().toLowerCase())

/** Alternativen i slumpad ordning. Sant/Falskt har alltid samma ordning. */
export function optionsFor(q: Question, rng: () => number): string[] | undefined {
  const wrong = wrongOf(q)
  if (!wrong.length) return undefined
  if (isTrueFalse(q.a)) return ['Sant', 'Falskt']
  return shuffle([q.a, ...wrong], rng)
}

export const usable = (q: Question) => q.q.trim() !== '' && q.a.trim() !== ''
/** En kategori kan spelas om den har minst lika många ifyllda frågor som tavlan har rader. */
export const playable = (c: Category, rows: number) => c.questions.filter(usable).length >= rows

export type Cell = { cat: number; row: number; value: number; q: Question; double: boolean; options?: string[] }
export type Board = { categories: { id: string; name: string }[]; rows: number; cells: Cell[] }

export type Game = {
  teams: Team[]
  settings: Settings
  boards: Board[]
  final: { category: string; q: Question; options?: string[] } | null
  round: number
  used: string[]
  /** Alla poängändringar i ordning. Ställningen är summan, så ångra är att ta bort den sista. */
  log: LogEntry[]
  chooser: number
  phase: 'board' | 'final' | 'over'
}

export type LogEntry = {
  kind: 'question' | 'manual' | 'final'
  deltas: Record<string, number>
  cellKey?: string
  round?: number
  chooserBefore: number
}

const shuffle = <T,>(list: T[], rng: () => number): T[] => {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Vilken svårighetsnivå (1–5) en rad ska ha. 5 rader ger 1–5, 3 rader ger 1, 3, 5. */
export const levelFor = (row: number, rows: number) => (rows <= 1 ? 3 : Math.round(1 + (row * 4) / (rows - 1)))

/** Väljer en fråga per rad, närmaste nivå först, utan dubbletter. Frågor i `avoid` tas bara om det inte finns andra. */
export function pickQuestions(c: Category, rows: number, avoid: Set<string>, rng: () => number): Question[] {
  const pool = shuffle(c.questions.filter(usable), rng)
  const out: Question[] = []
  for (let row = 0; row < rows; row++) {
    const want = levelFor(row, rows)
    const rank = (q: Question) => Math.abs(q.level - want) * 2 + (avoid.has(q.id) ? 1 : 0)
    const best = pool.filter((q) => !out.includes(q)).sort((a, b) => rank(a) - rank(b))[0]
    if (best) out.push(best)
  }
  return out.sort((a, b) => a.level - b.level)
}

export function createGame(
  teams: Team[],
  settings: Settings,
  lib: Library,
  recent: string[] = [],
  rng: () => number = Math.random,
): Game | null {
  const all = allCategories(lib).filter((c) => playable(c, settings.rows))
  if (!all.length) return null
  const picked = all.filter((c) => settings.picked.includes(c.id))
  // Valda kategorier först, resten fylls på slumpmässigt
  const order = [...shuffle(picked, rng), ...shuffle(all.filter((c) => !picked.includes(c)), rng)]
  const perRound = Math.min(settings.cats, order.length)
  const avoid = new Set(recent)
  const boards: Board[] = []
  for (let r = 0; r < settings.rounds; r++) {
    // Nya kategorier i rond två om det finns tillräckligt
    const start = order.length >= perRound * (r + 1) ? perRound * r : Math.max(0, order.length - perRound)
    const cats = order.slice(start, start + perRound)
    const cells: Cell[] = []
    cats.forEach((c, ci) => {
      pickQuestions(c, settings.rows, avoid, rng).forEach((q, row) => {
        avoid.add(q.id)
        cells.push({ cat: ci, row, value: settings.step * (row + 1) * (r + 1), q, double: false })
      })
    })
    if (settings.double) {
      // Dubbelchans hamnar inte på översta raden
      const spots = shuffle(cells.filter((c) => c.row > 0 || settings.rows === 1), rng)
      spots.slice(0, r + 1).forEach((c) => (c.double = true))
    }
    const share = CHOICE_SHARE[settings.choices]
    const can = cells.filter((c) => !c.q.always && wrongOf(c.q).length > 0)
    const drawn = new Set(shuffle(can, rng).slice(0, Math.round(can.length * share)))
    cells.forEach((c) => {
      if (c.q.always || drawn.has(c)) c.options = optionsFor(c.q, rng)
    })
    boards.push({ categories: cats.map((c) => ({ id: c.id, name: c.name })), rows: settings.rows, cells })
  }

  let final: Game['final'] = null
  if (settings.final) {
    const used = new Set(boards.flatMap((b) => b.cells.map((c) => c.q.id)))
    const rest = all.flatMap((c) => c.questions.filter((q) => usable(q) && !used.has(q.id)).map((q) => ({ category: c.name, q })))
    if (rest.length) {
      const max = Math.max(...rest.map((x) => x.q.level))
      const hard = shuffle(rest.filter((x) => x.q.level >= Math.min(max, 4)), rng)
      const chosen = hard.find((x) => !avoid.has(x.q.id)) ?? hard[0]
      const withOptions = chosen.q.always || rng() < CHOICE_SHARE[settings.choices]
      final = { ...chosen, ...(withOptions ? { options: optionsFor(chosen.q, rng) } : {}) }
    }
  }
  return { teams, settings, boards, final, round: 0, used: [], log: [], chooser: 0, phase: 'board' }
}

export const cellKey = (round: number, c: Cell) => `${round}:${c.cat}:${c.row}`

export function scores(g: Game): Record<string, number> {
  const s: Record<string, number> = Object.fromEntries(g.teams.map((t) => [t.id, 0]))
  for (const e of g.log) for (const [id, d] of Object.entries(e.deltas)) s[id] = (s[id] ?? 0) + d
  return s
}

/** Hur mycket ett lag får satsa på en Dubbelchans. */
export function maxWager(g: Game, teamId: string): number {
  const top = g.settings.step * g.settings.rows * (g.round + 1)
  return Math.max(top, scores(g)[teamId] ?? 0)
}
export const finalMax = (g: Game, teamId: string) => Math.max(g.settings.step * 5, scores(g)[teamId] ?? 0)

/** marks: lag-id → rätt (1) eller fel (-1). wager används för Dubbelchans. */
export function resolveCell(g: Game, cell: Cell, marks: Record<string, 1 | -1>, wager?: number): Game {
  const value = wager ?? cell.value
  const deltas: Record<string, number> = {}
  let winner = -1
  for (const [id, m] of Object.entries(marks)) {
    if (m === 1) {
      deltas[id] = value
      winner = g.teams.findIndex((t) => t.id === id)
    } else if (g.settings.minus) deltas[id] = -value
  }
  const key = cellKey(g.round, cell)
  const used = [...g.used, key]
  const chooser = winner >= 0 ? winner : (g.chooser + 1) % g.teams.length
  const next: Game = {
    ...g,
    used,
    chooser,
    log: [...g.log, { kind: 'question', deltas, cellKey: key, round: g.round, chooserBefore: g.chooser }],
  }
  return advance(next)
}

/** Går vidare till nästa rond, finalen eller slutet när tavlan är tom. */
export function advance(g: Game): Game {
  const board = g.boards[g.round]
  if (board.cells.some((c) => !g.used.includes(cellKey(g.round, c)))) return { ...g, phase: 'board' }
  if (g.round + 1 < g.boards.length) {
    // Laget med lägst poäng får börja nästa rond
    const s = scores(g)
    const low = g.teams.reduce((best, t, i) => (s[t.id] < s[g.teams[best].id] ? i : best), 0)
    return { ...g, round: g.round + 1, chooser: low, phase: 'board' }
  }
  return { ...g, phase: g.final ? 'final' : 'over' }
}

export function adjust(g: Game, teamId: string, delta: number): Game {
  if (!delta) return g
  return { ...g, log: [...g.log, { kind: 'manual', deltas: { [teamId]: delta }, chooserBefore: g.chooser }] }
}

export function finishFinal(g: Game, marks: Record<string, boolean>, wagers: Record<string, number>): Game {
  const deltas: Record<string, number> = {}
  for (const t of g.teams) deltas[t.id] = (marks[t.id] ? 1 : -1) * (wagers[t.id] ?? 0)
  return { ...g, phase: 'over', log: [...g.log, { kind: 'final', deltas, chooserBefore: g.chooser }] }
}

export function undo(g: Game): Game {
  const last = g.log.at(-1)
  if (!last) return g
  const log = g.log.slice(0, -1)
  if (last.kind === 'question')
    return { ...g, log, used: g.used.filter((k) => k !== last.cellKey), round: last.round ?? g.round, chooser: last.chooserBefore, phase: 'board' }
  if (last.kind === 'final') return { ...g, log, phase: 'final' }
  return { ...g, log }
}

export function ranking(g: Game): { team: Team; score: number; place: number }[] {
  const s = scores(g)
  const list = g.teams.map((team) => ({ team, score: s[team.id] })).sort((a, b) => b.score - a.score)
  return list.map((x) => ({ ...x, place: list.findIndex((y) => y.score === x.score) + 1 }))
}

/** Delar in namn i lag så jämnt det går. */
export function splitIntoTeams(names: string[], count: number, rng: () => number = Math.random): string[][] {
  const out: string[][] = Array.from({ length: count }, () => [])
  shuffle(names, rng).forEach((n, i) => out[i % count].push(n))
  return out
}
