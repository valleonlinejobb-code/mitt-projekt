import { DEFAULT_SETTINGS, MAX_TEAMS, newId, type Category, type Game, type Library, type Question, type Settings, type Team } from './game'

const KEY = 'fragespel.v1'
const SESSION = 'fragespel.session.v1'

export type Saved = {
  teams: Team[]
  players: string
  settings: Settings
  library: Library
  recent: string[]
}

export const defaultTeams = (): Team[] => [0, 1].map((i) => ({ id: newId(), name: `Lag ${i + 1}`, color: i, members: [] }))

export function defaultSaved(): Saved {
  return { teams: defaultTeams(), players: '', settings: { ...DEFAULT_SETTINGS }, library: { custom: [], edits: {} }, recent: [] }
}

const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d)
const int = (v: unknown, min: number, max: number, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

function category(raw: unknown, custom: boolean): Category | null {
  const c = obj(raw)
  if (typeof c.id !== 'string' || typeof c.name !== 'string') return null
  const questions: Question[] = list(c.questions).map((x) => {
    const q = obj(x)
    const wrong = list(q.wrong).filter((w): w is string => typeof w === 'string').slice(0, 3)
    return {
      id: str(q.id) || newId(), level: int(q.level, 1, 5, 3), q: str(q.q), a: str(q.a),
      ...(wrong.length ? { wrong } : {}), ...(q.always === true ? { always: true } : {}),
    }
  })
  return { id: c.id, name: c.name, ...(custom ? { custom: true } : {}), questions }
}

/** Gör om vilken data som helst (lokal, från molnet, trasig) till en giltig Saved. */
export function sanitize(raw: unknown): Saved {
  const base = defaultSaved()
  const r = obj(raw)
  const s = obj(r.settings)
  const bool = (k: 'minus' | 'double' | 'final' | 'sound') => (typeof s[k] === 'boolean' ? (s[k] as boolean) : base.settings[k])
  const settings: Settings = {
    cats: int(s.cats, 3, 6, base.settings.cats),
    rows: int(s.rows, 3, 5, base.settings.rows),
    step: s.step === 200 ? 200 : 100,
    rounds: s.rounds === 2 ? 2 : 1,
    minus: bool('minus'),
    double: bool('double'),
    final: bool('final'),
    sound: bool('sound'),
    timer: int(s.timer, 0, 120, base.settings.timer),
    choices: ['off', 'some', 'half', 'all'].includes(s.choices as string) ? (s.choices as Settings['choices']) : base.settings.choices,
    picked: list(s.picked).filter((x): x is string => typeof x === 'string'),
  }
  const teams = list(r.teams)
    .slice(0, MAX_TEAMS)
    .map((x, i) => {
      const t = obj(x)
      return {
        id: str(t.id) || newId(),
        name: str(t.name, `Lag ${i + 1}`),
        color: int(t.color, 0, 7, i),
        members: list(t.members).filter((m): m is string => typeof m === 'string'),
      }
    })
  const lib = obj(r.library)
  const custom = list(lib.custom).map((c) => category(c, true)).filter((c): c is Category => !!c)
  const edits: Record<string, Category> = {}
  for (const [id, v] of Object.entries(obj(lib.edits))) {
    const c = category(v, false)
    if (c && c.id === id) edits[id] = c
  }
  return {
    teams: teams.length >= 1 ? teams : base.teams,
    players: str(r.players),
    settings,
    library: { custom, edits },
    recent: list(r.recent).filter((x): x is string => typeof x === 'string').slice(-500),
  }
}

export type Stored = { data: Saved; savedAt: number }

export function loadStored(): Stored {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { savedAt?: unknown } | null
    if (!raw || typeof raw !== 'object') return { data: defaultSaved(), savedAt: 0 }
    return { data: sanitize(raw), savedAt: typeof raw.savedAt === 'number' ? raw.savedAt : 0 }
  } catch {
    return { data: defaultSaved(), savedAt: 0 }
  }
}

export function saveStored(data: Saved, savedAt: number) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...data, savedAt }))
  } catch {
    // Privat läge eller fullt
  }
}

export function loadSession(): Game | null {
  try {
    const g = JSON.parse(localStorage.getItem(SESSION) ?? 'null') as Game | null
    if (!g || !Array.isArray(g.teams) || !g.teams.length || !Array.isArray(g.boards) || !g.boards[g.round] || !Array.isArray(g.log) || !Array.isArray(g.used)) return null
    return g
  } catch {
    return null
  }
}

export function saveSession(g: Game | null) {
  try {
    if (g) localStorage.setItem(SESSION, JSON.stringify(g))
    else localStorage.removeItem(SESSION)
  } catch {
    // ignoreras
  }
}
