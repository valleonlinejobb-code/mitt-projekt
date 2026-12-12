import { DEFAULT_SETTINGS, MAX_PLAYERS, newId, parseWords, type Player, type Settings, type Stats } from './game'

const KEY = 'fakeartist.v1'
const SESSION_KEY = 'fakeartist.session.v1'

export type Saved = {
  players: Player[]
  settings: Settings
  customWords: string[]
  stats: Stats
  recentWords: string[]
  roundsPlayed: number
}

export function defaultSaved(): Saved {
  return {
    players: ['Spelare 1', 'Spelare 2', 'Spelare 3', 'Spelare 4'].map((name) => ({ id: newId(), name })),
    settings: { ...DEFAULT_SETTINGS },
    customWords: [],
    stats: {},
    recentWords: [],
    roundsPlayed: 0,
  }
}

/** Gör om vilken data som helst (lokal, från molnet, trasig) till en giltig Saved. Lagar i stället för att krascha. */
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
      if (Array.isArray(DEFAULT_SETTINGS[k]) ? Array.isArray(v) : typeof v === typeof DEFAULT_SETTINGS[k]) {
        ;(settings as Record<string, unknown>)[k] = v
      }
    }
  }

  return {
    players: players.length >= 3 ? players : base.players,
    settings,
    customWords: Array.isArray(r.customWords) ? parseWords(r.customWords.filter((w) => typeof w === 'string').join('\n')) : [],
    stats: r.stats && typeof r.stats === 'object' ? (r.stats as Stats) : {},
    recentWords: Array.isArray(r.recentWords) ? r.recentWords.filter((w) => typeof w === 'string') : [],
    roundsPlayed: typeof r.roundsPlayed === 'number' ? r.roundsPlayed : 0,
  }
}

/** Det som ligger i webbläsaren: datan och när den senast ändrades (ms sedan 1970). */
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
    /* privat läge eller full lagring: spelet fungerar ändå */
  }
}

// ---------- Pågående runda (bara på den här enheten) ----------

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
    const round = raw?.round as Record<string, unknown> | undefined
    const ok =
      raw &&
      typeof raw === 'object' &&
      Array.isArray(raw.players) &&
      raw.players.length >= 3 &&
      round &&
      typeof round.word === 'string' &&
      typeof round.fakeId === 'string' &&
      Array.isArray(round.order) &&
      Array.isArray(raw.strokes) &&
      typeof raw.turn === 'number' &&
      raw.phase &&
      typeof (raw.phase as Record<string, unknown>).kind === 'string'
    return ok ? (raw as T) : null
  } catch {
    return null
  }
}
