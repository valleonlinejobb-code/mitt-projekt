// ---------- Typer ----------

export type Player = { id: string; name: string }

export type VoteMode = 'open' | 'secret'
export type Team = 'mafia' | 'town'
/** Vad rollen kan göra på natten. */
export type Ability = 'none' | 'kill' | 'save' | 'check'

export type RoleDef = {
  id: string
  name: string
  text: string
  team: Team
  ability: Ability
  /** Inbyggda roller kan inte tas bort. */
  builtin?: boolean
}

export const CITIZEN_ID = 'citizen'

export const BUILTIN_ROLES: RoleDef[] = [
  { id: 'mafia', name: 'Maffia', team: 'mafia', ability: 'kill', builtin: true, text: 'Ni väljer ett offer varje natt. Låtsas vara oskyldiga på dagen.' },
  { id: 'doctor', name: 'Doktor', team: 'town', ability: 'save', builtin: true, text: 'Varje natt väljer du någon att rädda. Räddar du rätt person överlever den natten.' },
  { id: 'police', name: 'Polis', team: 'town', ability: 'check', builtin: true, text: 'Varje natt väljer du en person och får veta om den är maffia.' },
  { id: CITIZEN_ID, name: 'Medborgare', team: 'town', ability: 'none', builtin: true, text: 'Du har ingen särskild förmåga. Lyssna, tänk och rösta rätt.' },
]

export const ABILITY_LABEL: Record<Ability, string> = {
  none: 'Ingen förmåga',
  kill: 'Väljer offer (som maffian)',
  save: 'Räddar en person (som doktorn)',
  check: 'Undersöker en person (som polisen)',
}
export const TEAM_LABEL: Record<Team, string> = { town: 'Staden', mafia: 'Maffian' }

export type Settings = {
  /** Automatisk fördelning av maffia, doktor och polis efter antal spelare. */
  autoMix: boolean
  /** Visa vilken roll en utröstad eller dödad spelare hade. */
  revealRoles: boolean
  voteMode: VoteMode
  sound: boolean
  vibration: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  autoMix: true,
  revealRoles: true,
  voteMode: 'open',
  sound: true,
  vibration: true,
}

export const MIN_PLAYERS = 4
export const MAX_PLAYERS = 16
export const MAX_CUSTOM_ROLES = 20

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

export const allRoles = (custom: RoleDef[]): RoleDef[] => [...BUILTIN_ROLES, ...custom]

export function roleOf(defs: RoleDef[], id: string): RoleDef {
  return defs.find((d) => d.id === id) ?? BUILTIN_ROLES[3]
}

/** Rensar en egen roll: kortare text, inget "builtin", giltiga val. */
export function cleanRole(r: Partial<RoleDef> | null | undefined): RoleDef | null {
  if (!r || typeof r !== 'object') return null
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 24) : ''
  if (!name || typeof r.id !== 'string' || !r.id) return null
  const team: Team = r.team === 'mafia' ? 'mafia' : 'town'
  const ability: Ability = r.ability === 'kill' || r.ability === 'save' || r.ability === 'check' ? r.ability : 'none'
  const text = typeof r.text === 'string' ? r.text.trim().slice(0, 140) : ''
  return { id: r.id, name, text: text || 'Egen roll.', team, ability }
}

export function mafiaCount(n: number): number {
  return n <= 6 ? 1 : n <= 10 ? 2 : 3
}

/** Antal per roll-id. Rollen "citizen" fyller alltid ut resten. */
export type Mix = Record<string, number>

/** Automatisk fördelning av de inbyggda rollerna, så att det alltid blir minst en medborgare. */
export function autoBuiltin(n: number): { mafia: number; doctor: number; police: number } {
  const mafia = mafiaCount(n)
  let doctor = 1
  let police = 1
  while (mafia + doctor + police > n - 1) {
    if (police) police = 0
    else doctor = 0
  }
  return { mafia, doctor, police }
}

/**
 * Så många av varje roll det blir. I auto-läge bestäms maffia/doktor/polis av antalet spelare,
 * annars av `counts`. Egna roller räknas alltid från `counts`.
 */
export function mixFor(n: number, settings: Pick<Settings, 'autoMix'>, custom: RoleDef[], counts: Record<string, number>): Mix {
  const mix: Mix = {}
  const auto = autoBuiltin(n)
  for (const d of BUILTIN_ROLES) {
    if (d.id === CITIZEN_ID) continue
    mix[d.id] = settings.autoMix ? auto[d.id as keyof typeof auto] : Math.max(0, Math.floor(counts[d.id] ?? 0))
  }
  for (const d of custom) mix[d.id] = Math.max(0, Math.floor(counts[d.id] ?? 0))
  const used = Object.values(mix).reduce((a, b) => a + b, 0)
  mix[CITIZEN_ID] = n - used
  return mix
}

export type Roles = Record<string, string>

/** Kontrollerar att fördelningen går att spela. Returnerar ett felmeddelande eller null. */
export function validateMix(n: number, mix: Mix, defs: RoleDef[]): string | null {
  if (n < MIN_PLAYERS) return `Minst ${MIN_PLAYERS} spelare behövs.`
  if (n > MAX_PLAYERS) return `Högst ${MAX_PLAYERS} spelare.`
  if ((mix[CITIZEN_ID] ?? 0) < 0) return 'Det är fler roller än spelare. Minska antalet roller.'
  const mafia = defs.filter((d) => d.team === 'mafia').reduce((a, d) => a + (mix[d.id] ?? 0), 0)
  if (mafia < 1) return 'Minst en maffiaspelare behövs.'
  if (mafia * 2 >= n) return 'Maffian är för stor. De måste vara färre än hälften av spelarna.'
  return null
}

export function createRoles(players: Player[], settings: Settings, custom: RoleDef[], counts: Record<string, number>, rng: Rng = cryptoRng): Roles | { error: string } {
  const defs = allRoles(custom)
  const mix = mixFor(players.length, settings, custom, counts)
  const err = validateMix(players.length, mix, defs)
  if (err) return { error: err }
  const deck = defs.flatMap((d) => Array<string>(mix[d.id] ?? 0).fill(d.id))
  const mixed = shuffle(deck, rng)
  return Object.fromEntries(players.map((p, i) => [p.id, mixed[i]]))
}

/** De andra spelarna i samma maffialag (bara maffian känner varandra). */
export function partnersOf(roles: Roles, defs: RoleDef[], id: string): string[] {
  if (roleOf(defs, roles[id]).team !== 'mafia') return []
  return Object.keys(roles).filter((x) => x !== id && roleOf(defs, roles[x]).team === 'mafia')
}

// ---------- Natten ----------

/** Allt som valts under en natt. Alla levande spelar en tur, även de utan förmåga. */
export type NightPicks = { kills: Record<string, string>; saves: string[] }

export const emptyPicks = (): NightPicks => ({ kills: {}, saves: [] })

export type NightResult = { killed: string | null; saved: boolean; target: string | null }

/** Offret är det flest valt (lika lottas). Räddas om någon doktor valde samma person. */
export function resolveNight(picks: NightPicks, rng: Rng = cryptoRng): NightResult {
  const votes = Object.values(picks.kills)
  if (!votes.length) return { killed: null, saved: false, target: null }
  const counts: Record<string, number> = {}
  for (const t of votes) counts[t] = (counts[t] ?? 0) + 1
  const max = Math.max(...Object.values(counts))
  const tops = Object.keys(counts).filter((t) => counts[t] === max)
  const target = tops[Math.floor(rng() * tops.length)]
  if (picks.saves.includes(target)) return { killed: null, saved: true, target }
  return { killed: target, saved: false, target }
}

// ---------- Vinst ----------

export type Winner = 'town' | 'mafia'

export function checkWin(roles: Roles, defs: RoleDef[], alive: string[]): Winner | null {
  const mafia = alive.filter((id) => roleOf(defs, roles[id]).team === 'mafia').length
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

export function applyResult(stats: Stats, players: Player[], roles: Roles, defs: RoleDef[], winner: Winner): Stats {
  const next: Stats = { ...stats }
  for (const p of players) {
    const s = { ...(next[p.name] ?? { games: 0, wins: 0, asMafia: 0, mafiaWins: 0 }) }
    const mafia = roleOf(defs, roles[p.id]).team === 'mafia'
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
