import { WORD_CATEGORIES } from '../data/words'

// ---------- Typer ----------

export type Player = { id: string; name: string }
export type StrokeMode = 'line' | 'ink'
export type VoteMode = 'open' | 'secret'

export type Settings = {
  /** Hur många varv alla ritar (1–3). */
  laps: number
  /** line = en sammanhängande linje per tur. ink = en bläckbudget som får delas upp på flera streck. */
  mode: StrokeMode
  /** Valda kategorier. Tom lista = alla. */
  categoryIds: string[]
  /** Avslöjad falsk konstnär får gissa ordet. */
  lastGuess: boolean
  voteMode: VoteMode
  sound: boolean
  vibration: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  laps: 2,
  mode: 'line',
  categoryIds: [],
  lastGuess: true,
  voteMode: 'open',
  sound: true,
  vibration: true,
}

export const MIN_PLAYERS = 3
export const MAX_PLAYERS = 10

/** Ritytan är kvadratisk och räknas i 0–1000, oavsett skärmstorlek. */
export const CANVAS = 1000
/** Längd på bläckbudgeten per tur i läget "ink", i ritytans enheter. */
export const INK_BUDGET = 1100
/** Så mycket måste ritas för att en tur ska räknas. */
export const MIN_INK = 30

export type Pt = [number, number]
/** Ett streck. En tur kan ha flera streck i läget ink. */
export type Stroke = { by: string; turn: number; pts: Pt[] }

/** Egna ord ligger i en egen kategori med fast id. */
export const CUSTOM_ID = 'egna'

export type Category = { id: string; name: string; words: string[]; custom?: boolean }

export function allCategories(customWords: string[]): Category[] {
  const base: Category[] = WORD_CATEGORIES.map((c) => ({ id: c.id, name: c.name, words: c.words }))
  return customWords.length ? [...base, { id: CUSTOM_ID, name: 'Egna ord', words: customWords, custom: true }] : base
}

export const PLAYER_COLORS = [
  { name: 'Röd', hex: '#ff5a4f' },
  { name: 'Gul', hex: '#ffd23f' },
  { name: 'Grön', hex: '#4ade80' },
  { name: 'Blå', hex: '#4da3ff' },
  { name: 'Lila', hex: '#b57bff' },
  { name: 'Orange', hex: '#ff9a3c' },
  { name: 'Turkos', hex: '#2fe0d0' },
  { name: 'Rosa', hex: '#ff6fb5' },
  { name: 'Limegrön', hex: '#c6ff4a' },
  { name: 'Vit', hex: '#f3eee6' },
]

export function colorOf(index: number) {
  return PLAYER_COLORS[index % PLAYER_COLORS.length]
}

export function maxLaps(): number {
  return 3
}

// ---------- Slump ----------

export type Rng = () => number

export const cryptoRng: Rng = () => {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return a[0] / 2 ** 32
}

export function pick<T>(arr: readonly T[], rng: Rng): T {
  return arr[Math.floor(rng() * arr.length)]
}

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
}

// ---------- Runda ----------

export type Round = {
  number: number
  categoryId: string
  categoryName: string
  word: string
  fakeId: string
  /** Turordning: spelare-id per tur, så många varv som valts. */
  order: string[]
}

export function clampSettings(s: Settings): Settings {
  return { ...s, laps: Math.min(Math.max(Math.round(s.laps) || 1, 1), 3) }
}

export function createRound(input: {
  players: Player[]
  settings: Settings
  customWords: string[]
  recentWords: string[]
  number: number
  rng?: Rng
}): Round | { error: string } {
  const { players, customWords, recentWords, number } = input
  const rng = input.rng ?? cryptoRng
  if (players.length < MIN_PLAYERS) return { error: `Minst ${MIN_PLAYERS} spelare behövs.` }
  if (players.length > MAX_PLAYERS) return { error: `Högst ${MAX_PLAYERS} spelare.` }
  const settings = clampSettings(input.settings)

  const cats = allCategories(customWords).filter((c) => !settings.categoryIds.length || settings.categoryIds.includes(c.id))
  const usable = cats.filter((c) => c.words.length > 0)
  if (!usable.length) return { error: 'Det finns inga ord i de valda kategorierna. Välj fler kategorier.' }

  const recent = new Set(recentWords.map(normalize))
  const fresh = usable
    .map((c) => ({ ...c, words: c.words.filter((w) => !recent.has(normalize(w))) }))
    .filter((c) => c.words.length > 0)
  const source = fresh.length ? fresh : usable

  const cat = pick(source, rng)
  const word = pick(cat.words, rng)
  const fake = pick(players, rng)

  // Slumpad startspelare, sedan runt bordet i listans ordning
  const start = Math.floor(rng() * players.length)
  const lap = [...players.slice(start), ...players.slice(0, start)].map((p) => p.id)
  const order = Array.from({ length: settings.laps }, () => lap).flat()

  return { number, categoryId: cat.id, categoryName: cat.name, word, fakeId: fake.id, order }
}

export type Role = { kind: 'artist'; word: string; category: string } | { kind: 'fake'; category: string }

export function roleFor(round: Round, playerId: string): Role {
  return playerId === round.fakeId
    ? { kind: 'fake', category: round.categoryName }
    : { kind: 'artist', word: round.word, category: round.categoryName }
}

// ---------- Ritning ----------

export function dist(a: Pt, b: Pt): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}

export function strokeLength(pts: readonly Pt[]): number {
  let n = 0
  for (let i = 1; i < pts.length; i++) n += dist(pts[i - 1], pts[i])
  return n
}

/** Hur mycket som ritats i en tur (alla streck). */
export function inkUsed(strokes: readonly Stroke[], turn: number): number {
  return strokes.filter((s) => s.turn === turn).reduce((n, s) => n + strokeLength(s.pts), 0)
}

/** Tar bort punkter som ligger nästan på varandra och begränsar antalet, så att sparade streck blir små. */
export function simplify(pts: readonly Pt[], minDist = 3, maxPts = 600): Pt[] {
  if (pts.length <= 2) return pts.map((p) => [...p] as Pt)
  const out: Pt[] = [pts[0].slice() as Pt]
  for (let i = 1; i < pts.length - 1; i++) if (dist(out[out.length - 1], pts[i]) >= minDist) out.push(pts[i].slice() as Pt)
  out.push(pts[pts.length - 1].slice() as Pt)
  if (out.length <= maxPts) return out
  const step = out.length / maxPts
  const thinned = Array.from({ length: maxPts - 1 }, (_, i) => out[Math.floor(i * step)])
  thinned.push(out[out.length - 1])
  return thinned
}

/** Klipper ett streck så att den totala längden inte överskrider det som är kvar. */
export function clipToInk(pts: readonly Pt[], inkLeft: number): Pt[] {
  if (inkLeft <= 0) return []
  const out: Pt[] = [pts[0]]
  let used = 0
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i])
    if (used + d <= inkLeft) {
      out.push(pts[i])
      used += d
    } else {
      const f = (inkLeft - used) / d
      out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f])
      break
    }
  }
  return out
}

// ---------- Röstning ----------

export function tally(votes: Record<string, string>): Record<string, number> {
  const t: Record<string, number> = {}
  for (const target of Object.values(votes)) t[target] = (t[target] ?? 0) + 1
  return t
}

export function topVoted(votes: Record<string, string>): string[] {
  const t = tally(votes)
  const max = Math.max(0, ...Object.values(t))
  return max === 0 ? [] : Object.keys(t).filter((id) => t[id] === max)
}

export type VoteDecision =
  | { kind: 'accused'; playerId: string }
  | { kind: 'runoff'; candidates: string[] }
  | { kind: 'tie' }

/** Flest röster blir anklagad. Lika: en utslagsomröstning mellan de lika, och är det lika igen vinner den falska. */
export function decideVote(votes: Record<string, string>, isRunoff: boolean): VoteDecision {
  const top = topVoted(votes)
  if (top.length === 1) return { kind: 'accused', playerId: top[0] }
  if (!isRunoff) return { kind: 'runoff', candidates: top }
  return { kind: 'tie' }
}

export type Winner = 'artists' | 'fake'

export function winnerAfter(round: Round, accused: string | null, fakeGuessedRight: boolean): { winner: Winner; reason: string } {
  if (accused === null) return { winner: 'fake', reason: 'Omröstningen blev oavgjord' }
  if (accused !== round.fakeId) return { winner: 'fake', reason: 'Fel person anklagades' }
  if (fakeGuessedRight) return { winner: 'fake', reason: 'Den falska gissade rätt ord' }
  return { winner: 'artists', reason: 'Den falska konstnären avslöjades' }
}

// ---------- Poäng och statistik ----------

export type PlayerStats = { rounds: number; wins: number; asFake: number; fakeWins: number; points: number }
export type Stats = Record<string, PlayerStats>

export const POINTS = { artist: 1, fake: 2 }

export function emptyStats(): PlayerStats {
  return { rounds: 0, wins: 0, asFake: 0, fakeWins: 0, points: 0 }
}

export function applyResult(stats: Stats, players: Player[], round: Round, winner: Winner): Stats {
  const next: Stats = { ...stats }
  for (const p of players) {
    const s = { ...(next[p.name] ?? emptyStats()) }
    const isFake = p.id === round.fakeId
    s.rounds += 1
    if (isFake) s.asFake += 1
    const won = (winner === 'fake') === isFake
    if (won) {
      s.wins += 1
      if (isFake) s.fakeWins += 1
      s.points += isFake ? POINTS.fake : POINTS.artist
    }
    next[p.name] = s
  }
  return next
}

export function rememberWord(recent: string[], word: string, limit = 80): string[] {
  return [word, ...recent.filter((w) => normalize(w) !== normalize(word))].slice(0, limit)
}

/** Läser ut ord från text, ett per rad. Tomma rader och dubbletter tas bort. */
export function parseWords(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of text.split('\n')) {
    const w = raw.trim().slice(0, 40)
    const k = normalize(w)
    if (!w || !k || seen.has(k)) continue
    seen.add(k)
    out.push(w)
  }
  return out
}
