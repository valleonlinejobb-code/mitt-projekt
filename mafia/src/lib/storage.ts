import { DEFAULT_SETTINGS, MAX_CUSTOM_ROLES, MAX_PLAYERS, cleanRole, newId, type Player, type RoleDef, type Settings, type Stats } from './game'

const KEY = 'mafia.v1'
const SESSION_KEY = 'mafia.session.v1'

export type Saved = {
  players: Player[]
  settings: Settings
  /** Egna roller du skapat. */
  customRoles: RoleDef[]
  /** Antal per roll (roll-id → antal). Används när fördelningen inte är automatisk, och alltid för egna roller. */
  counts: Record<string, number>
  stats: Stats
  roundsPlayed: number
}

export function defaultSaved(): Saved {
  return {
    players: Array.from({ length: 6 }, (_, i) => ({ id: newId(), name: `Spelare ${i + 1}` })),
    settings: { ...DEFAULT_SETTINGS },
    customRoles: [],
    counts: { mafia: 1, doctor: 1, police: 1 },
    stats: {},
    roundsPlayed: 0,
  }
}

/** Gör om vilken data som helst (lokal, från molnet, trasig) till en giltig Saved. */
export function sanitize(raw: unknown): Saved {
  const base = defaultSaved()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Partial<Saved>
  const players = Array.isArray(r.players)
    ? r.players.filter((p): p is Player => !!p && typeof p.id === 'string' && typeof p.name === 'string').slice(0, MAX_PLAYERS)
    : base.players
  const settings: Settings = { ...DEFAULT_SETTINGS }
  if (r.settings && typeof r.settings === 'object') {
    for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      const v = (r.settings as Record<string, unknown>)[k]
      if (typeof v === typeof DEFAULT_SETTINGS[k] && (k !== 'voteMode' || v === 'open' || v === 'secret')) (settings as Record<string, unknown>)[k] = v
    }
  }
  const seen = new Set(['mafia', 'doctor', 'police', 'citizen'])
  const customRoles: RoleDef[] = []
  if (Array.isArray(r.customRoles))
    for (const raw of r.customRoles) {
      const c = cleanRole(raw as Partial<RoleDef>)
      if (c && !seen.has(c.id) && customRoles.length < MAX_CUSTOM_ROLES) {
        seen.add(c.id)
        customRoles.push(c)
      }
    }
  const counts: Record<string, number> = { ...base.counts }
  if (r.counts && typeof r.counts === 'object')
    for (const [k, v] of Object.entries(r.counts)) if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_PLAYERS && (seen.has(k) || k in base.counts)) counts[k] = Math.floor(v)
  return {
    players: players.length >= 4 ? players : base.players,
    settings,
    customRoles,
    counts,
    stats: r.stats && typeof r.stats === 'object' ? (r.stats as Stats) : {},
    roundsPlayed: typeof r.roundsPlayed === 'number' ? r.roundsPlayed : 0,
  }
}

export type Stored = { data: Saved; savedAt: number }

export function loadStored(): Stored {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as (Partial<Saved> & { savedAt?: unknown }) | null
    if (!raw || typeof raw !== 'object') return { data: defaultSaved(), savedAt: 0 }
    return { data: sanitize(raw), savedAt: typeof raw.savedAt === 'number' ? raw.savedAt : 0 }
  } catch {
    return { data: defaultSaved(), savedAt: 0 }
  }
}

export function saveStored(data: Saved, savedAt: number): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...data, savedAt }))
  } catch {
    /* spelet fungerar ändå */
  }
}

// ---------- Pågående spel (bara på den här enheten) ----------

export function saveSession(session: unknown | null): void {
  try {
    if (session === null) localStorage.removeItem(SESSION_KEY)
    else localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    /* ignoreras */
  }
}

export function loadSession<T>(): T | null {
  try {
    const raw = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as Record<string, unknown> | null
    const ok =
      raw &&
      typeof raw === 'object' &&
      Array.isArray(raw.players) &&
      raw.players.length >= 4 &&
      raw.roles &&
      typeof raw.roles === 'object' &&
      Array.isArray(raw.defs) &&
      Array.isArray(raw.alive) &&
      typeof raw.night === 'number' &&
      raw.phase &&
      typeof (raw.phase as Record<string, unknown>).kind === 'string'
    return ok ? (raw as T) : null
  } catch {
    return null
  }
}
