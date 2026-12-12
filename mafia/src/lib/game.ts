// ---------- Typer ----------

export type Player = { id: string; name: string }
export type RoleKind = 'mafia' | 'doctor' | 'police' | 'citizen'
export type VoteMode = 'open' | 'secret'

export type Settings = {
  doctor: boolean
  police: boolean
  /** Visa vilken roll en utröstad eller dödad spelare hade. */
  revealRoles: boolean
  voteMode: VoteMode
  sound: boolean
  vibration: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  doctor: true,
  police: true,
  revealRoles: true,
  voteMode: 'open',
  sound: true,
  vibration: true,
}

export const MIN_PLAYERS = 4
export const MAX_PLAYERS = 16

export const ROLE_NAME: Record<RoleKind, string> = {
  mafia: 'Maffia',
  doctor: 'Doktor',
  police: 'Polis',
  citizen: 'Medborgare',
}

export const ROLE_TEXT: Record<RoleKind, string> = {
  mafia: 'Ni väljer ett offer varje natt. Låtsas vara oskyldiga på dagen.',
  doctor: 'Varje natt väljer du någon att rädda. Räddar du rätt person överlever den natten.',
  police: 'Varje natt väljer du en person och får veta om den är maffia.',
  citizen: 'Du har ingen särskild förmåga. Lyssna, tänk och rösta rätt.',
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
}

export type Rng = () => number
export const cryptoRng: Rng = () => {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return a[0] / 2 ** 32
}

export function shuffle<T>(arr: readonly T[], rng: Rng = cryptoRng): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ---------- Roller ----------

export function mafiaCount(n: number): number {
  return n <= 6 ? 1 : n <= 10 ? 2 : 3
}

export type Roles = Record<string, RoleKind>

export type Mix = { mafia: number; doctor: number; police: number; citizen: number }

/** Hur många av varje roll det blir. Specialroller får aldrig tränga ut alla vanliga medborgare. */
export function mixFor(n: number, s: Pick<Settings, 'doctor' | 'police'>): Mix {
  const mafia = mafiaCount(n)
  let doctor = s.doctor ? 1 : 0
  let police = s.police ? 1 : 0
  while (mafia + doctor + police > n - 1) {
    if (police) police = 0
    else doctor = 0
  }
  return { mafia, doctor, police, citizen: n - mafia - doctor - police }
}

export function createRoles(players: Player[], settings: Settings, rng: Rng = cryptoRng): Roles | { error: string } {
  if (players.length < MIN_PLAYERS) return { error: `Minst ${MIN_PLAYERS} spelare behövs.` }
  if (players.length > MAX_PLAYERS) return { error: `Högst ${MAX_PLAYERS} spelare.` }
  const m = mixFor(players.length, settings)
  const deck: RoleKind[] = [
    ...Array<RoleKind>(m.mafia).fill('mafia'),
    ...Array<RoleKind>(m.doctor).fill('doctor'),
    ...Array<RoleKind>(m.police).fill('police'),
    ...Array<RoleKind>(m.citizen).fill('citizen'),
  ]
  const mixed = shuffle(deck, rng)
  return Object.fromEntries(players.map((p, i) => [p.id, mixed[i]]))
}

export function partnersOf(roles: Roles, id: string): string[] {
  return Object.keys(roles).filter((x) => x !== id && roles[x] === 'mafia')
}

// ---------- Natten ----------

/** Allt som valts under en natt. Alla levande spelar en tur, även de utan förmåga. */
export type NightPicks = { mafia: Record<string, string>; save: string | null; check: string | null }

export const emptyPicks = (): NightPicks => ({ mafia: {}, save: null, check: null })

export type NightResult = { killed: string | null; saved: boolean; target: string | null }

/** Maffians offer är det flest röstat på (lika lottas). Doktorn räddar om den valde samma person. */
export function resolveNight(picks: NightPicks, rng: Rng = cryptoRng): NightResult {
  const votes = Object.values(picks.mafia)
  if (!votes.length) return { killed: null, saved: false, target: null }
  const counts: Record<string, number> = {}
  for (const t of votes) counts[t] = (counts[t] ?? 0) + 1
  const max = Math.max(...Object.values(counts))
  const tops = Object.keys(counts).filter((t) => counts[t] === max)
  const target = tops[Math.floor(rng() * tops.length)]
  if (picks.save === target) return { killed: null, saved: true, target }
  return { killed: target, saved: false, target }
}

// ---------- Vinst ----------

export type Winner = 'town' | 'mafia'

export function checkWin(roles: Roles, alive: string[]): Winner | null {
  const mafia = alive.filter((id) => roles[id] === 'mafia').length
  const rest = alive.length - mafia
  if (mafia === 0) return 'town'
  if (mafia >= rest) return 'mafia'
  return null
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

export type VoteDecision = { kind: 'out'; playerId: string } | { kind: 'runoff'; candidates: string[] } | { kind: 'none' }

/** Flest röster åker ut. Lika: utslagsomröstning, och är det lika igen åker ingen ut. */
export function decideVote(votes: Record<string, string>, isRunoff: boolean): VoteDecision {
  const top = topVoted(votes)
  if (top.length === 1) return { kind: 'out', playerId: top[0] }
  return isRunoff ? { kind: 'none' } : { kind: 'runoff', candidates: top }
}

// ---------- Statistik ----------

export type PlayerStats = { games: number; wins: number; asMafia: number; mafiaWins: number }
export type Stats = Record<string, PlayerStats>

export function applyResult(stats: Stats, players: Player[], roles: Roles, winner: Winner): Stats {
  const next: Stats = { ...stats }
  for (const p of players) {
    const s = { ...(next[p.name] ?? { games: 0, wins: 0, asMafia: 0, mafiaWins: 0 }) }
    const mafia = roles[p.id] === 'mafia'
    s.games += 1
    if (mafia) s.asMafia += 1
    if ((winner === 'mafia') === mafia) {
      s.wins += 1
      if (mafia) s.mafiaWins += 1
    }
    next[p.name] = s
  }
  return next
}
