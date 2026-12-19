import { LEGACY_IDS } from '../data/words'
import { DEFAULT_SETTINGS, MAX_PLAYERS, newId, type Category, type ExtraWords, type Player, type RemovedWords, type Settings, type Stats } from './game'

const KEY = 'impostor.v1'

export type Saved = {
  players: Player[]
  settings: Settings
  customCategories: Category[]
  extraWords: ExtraWords
  removedWords: RemovedWords
  stats: Stats
  recentWords: string[]
  roundsPlayed: number
}

export function defaultSaved(): Saved {
  return {
    players: ['Spelare 1', 'Spelare 2', 'Spelare 3', 'Spelare 4'].map((name) => ({ id: newId(), name })),
    settings: { ...DEFAULT_SETTINGS },
    customCategories: [],
    extraWords: {},
    removedWords: {},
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
    ? r.players
        .filter((p): p is Player => !!p && typeof p.id === 'string' && typeof p.name === 'string')
        .slice(0, MAX_PLAYERS)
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

  const customCategories = Array.isArray(r.customCategories)
    ? r.customCategories.filter(
        (c): c is Category => !!c && typeof c.id === 'string' && typeof c.name === 'string' && Array.isArray(c.words),
      )
    : []

  const extraWords: ExtraWords = {}
  if (r.extraWords && typeof r.extraWords === 'object') {
    for (const [oldId, list] of Object.entries(r.extraWords)) {
      if (!Array.isArray(list)) continue
      const id = LEGACY_IDS[oldId] ?? oldId
      const ok = list.filter((w) => w && typeof w.word === 'string' && Array.isArray(w.hints))
      if (ok.length)
        extraWords[id] = [
          ...(extraWords[id] ?? []),
          ...ok.map((w) => ({ word: w.word, hints: w.hints.filter((h) => typeof h === 'string'), difficulty: 'medium' as const, own: true })),
        ]
    }
  }

  const removedWords: RemovedWords = {}
  if (r.removedWords && typeof r.removedWords === 'object') {
    for (const [id, list] of Object.entries(r.removedWords as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue
      const ok = Array.from(new Set(list.filter((w): w is string => typeof w === 'string' && w.trim() !== '')))
      if (ok.length) removedWords[LEGACY_IDS[id] ?? id] = ok
    }
  }

  // Kategorierna slogs ihop till bredare: översätt gamla val.
  settings.categoryIds = Array.from(new Set(settings.categoryIds.map((id) => LEGACY_IDS[id] ?? id)))

  return {
    extraWords,
    removedWords,
    players: players.length >= 3 ? players : base.players,
    settings,
    customCategories: customCategories.map((c) => ({ ...c, custom: true, words: c.words.filter((w) => !w.own) })),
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
const SESSION_KEY = 'impostor.session.v1'

/** Sparar rundan som pågår, så att den finns kvar om sidan laddas om mitt i spelet. null rensar. */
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
      raw.players.length >= 3 &&
      raw.round && typeof raw.round === 'object' &&
      typeof (raw.round as Record<string, unknown>).word === 'string' &&
      Array.isArray((raw.round as Record<string, unknown>).order) &&
      raw.phase && typeof (raw.phase as Record<string, unknown>).kind === 'string' &&
      Array.isArray(raw.eliminated)
    return ok ? (raw as T) : null
  } catch {
    return null
  }
}
