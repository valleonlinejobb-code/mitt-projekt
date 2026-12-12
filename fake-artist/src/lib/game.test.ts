import { beforeEach, describe, expect, it } from 'vitest'
import { WORD_CATEGORIES } from '../data/words'
import {
  CUSTOM_ID,
  DEFAULT_SETTINGS,
  INK_BUDGET,
  allCategories,
  applyResult,
  clipToInk,
  createRound,
  decideVote,
  normalize,
  parseWords,
  roleFor,
  simplify,
  strokeLength,
  winnerAfter,
  type Player,
  type Pt,
} from './game'
import { defaultSaved, loadSession, loadStored, sanitize, saveSession, saveStored } from './storage'
import { fromDoc, remoteWins, toDoc } from './cloud'

const players: Player[] = ['A', 'B', 'C', 'D'].map((n) => ({ id: n.toLowerCase(), name: n }))
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return (seed - 1) / 2147483646
}
const make = (over: Partial<Parameters<typeof createRound>[0]> = {}) =>
  createRound({ players, settings: DEFAULT_SETTINGS, customWords: [], recentWords: [], number: 1, rng: seeded(7), ...over })

describe('orddata', () => {
  it('har många ord och inga dubbletter inom en kategori', () => {
    for (const c of WORD_CATEGORIES) {
      expect(c.words.length).toBeGreaterThan(20)
      expect(new Set(c.words.map(normalize)).size).toBe(c.words.length)
    }
  })
})

describe('createRound', () => {
  it('ger en falsk bland spelarna och en turordning med rätt antal varv', () => {
    const r = make()
    if ('error' in r) throw new Error(r.error)
    expect(players.map((p) => p.id)).toContain(r.fakeId)
    expect(r.order).toHaveLength(players.length * DEFAULT_SETTINGS.laps)
    expect(new Set(r.order.slice(0, 4)).size).toBe(4)
    expect(r.order.slice(0, 4)).toEqual(r.order.slice(4, 8))
  })
  it('kräver minst tre spelare', () => {
    expect('error' in make({ players: players.slice(0, 2) })).toBe(true)
  })
  it('undviker nyligen använda ord när det går', () => {
    const only = { ...DEFAULT_SETTINGS, categoryIds: ['djur'] }
    const words = WORD_CATEGORIES.find((c) => c.id === 'djur')!.words
    const recent = words.slice(1)
    const r = make({ settings: only, recentWords: recent })
    if ('error' in r) throw new Error(r.error)
    expect(r.word).toBe(words[0])
  })
  it('kan välja egna ord', () => {
    const r = make({ settings: { ...DEFAULT_SETTINGS, categoryIds: [CUSTOM_ID] }, customWords: ['Minecraft'] })
    if ('error' in r) throw new Error(r.error)
    expect(r.word).toBe('Minecraft')
    expect(allCategories(['x']).at(-1)?.id).toBe(CUSTOM_ID)
  })
  it('felmeddelande när valda kategorier saknar ord', () => {
    expect('error' in make({ settings: { ...DEFAULT_SETTINGS, categoryIds: [CUSTOM_ID] }, customWords: [] })).toBe(true)
  })
})

describe('roller', () => {
  it('den falska får aldrig ordet', () => {
    const r = make()
    if ('error' in r) throw new Error(r.error)
    const fake = roleFor(r, r.fakeId)
    expect(fake.kind).toBe('fake')
    expect(JSON.stringify(fake)).not.toContain(r.word)
    const other = players.find((p) => p.id !== r.fakeId)!
    expect(roleFor(r, other.id)).toMatchObject({ kind: 'artist', word: r.word })
  })
})

describe('streck', () => {
  it('mäter längd och klipper vid bläckgränsen', () => {
    const pts: Pt[] = [[0, 0], [100, 0], [100, 100]]
    expect(strokeLength(pts)).toBe(200)
    expect(strokeLength(clipToInk(pts, 150))).toBeCloseTo(150)
    expect(clipToInk(pts, 0)).toEqual([])
    expect(INK_BUDGET).toBeGreaterThan(0)
  })
  it('förenklar utan att tappa ändpunkterna', () => {
    const pts: Pt[] = Array.from({ length: 2000 }, (_, i) => [i * 0.1, 0])
    const s = simplify(pts)
    expect(s.length).toBeLessThanOrEqual(600)
    expect(s[0]).toEqual([0, 0])
    expect(s.at(-1)).toEqual(pts.at(-1))
  })
})

describe('röstning och poäng', () => {
  it('flest röster anklagas, lika ger utslagsomröstning och sedan oavgjort', () => {
    expect(decideVote({ a: 'b', c: 'b', d: 'a' }, false)).toEqual({ kind: 'accused', playerId: 'b' })
    expect(decideVote({ a: 'b', b: 'a' }, false)).toMatchObject({ kind: 'runoff' })
    expect(decideVote({ a: 'b', b: 'a' }, true)).toEqual({ kind: 'tie' })
  })
  it('vinnare', () => {
    const r = make()
    if ('error' in r) throw new Error(r.error)
    const other = players.find((p) => p.id !== r.fakeId)!.id
    expect(winnerAfter(r, other, false).winner).toBe('fake')
    expect(winnerAfter(r, null, false).winner).toBe('fake')
    expect(winnerAfter(r, r.fakeId, true).winner).toBe('fake')
    expect(winnerAfter(r, r.fakeId, false).winner).toBe('artists')
  })
  it('poängen delas ut efter namn', () => {
    const r = make()
    if ('error' in r) throw new Error(r.error)
    const s = applyResult({}, players, r, 'artists')
    const fakeName = players.find((p) => p.id === r.fakeId)!.name
    expect(s[fakeName].points).toBe(0)
    expect(Object.values(s).filter((x) => x.points === 1)).toHaveLength(3)
    const s2 = applyResult(s, players, r, 'fake')
    expect(s2[fakeName].points).toBe(2)
    expect(s2[fakeName].fakeWins).toBe(1)
  })
})

describe('egna ord', () => {
  it('tar bort tomma rader och dubbletter', () => {
    expect(parseWords('Katt\n\n katt \nHund\n')).toEqual(['Katt', 'Hund'])
  })
})

describe('sparning', () => {
  beforeEach(() => localStorage.clear())
  it('rundtur lokalt', () => {
    const d = { ...defaultSaved(), customWords: ['Minecraft'] }
    saveStored(d, 123)
    const l = loadStored()
    expect(l.savedAt).toBe(123)
    expect(l.data.customWords).toEqual(['Minecraft'])
  })
  it('trasig data repareras', () => {
    expect(sanitize({ players: 'x', settings: 5, customWords: [1, 'ok'], stats: null }).customWords).toEqual(['ok'])
    expect(sanitize(null).players.length).toBeGreaterThanOrEqual(3)
    localStorage.setItem('fakeartist.v1', '{trasig')
    expect(loadStored().data.players.length).toBeGreaterThanOrEqual(3)
  })
  it('molndokument: rundtur, skräp och för stor data', () => {
    const d = { ...defaultSaved(), customWords: ['Minecraft'] }
    expect(fromDoc(toDoc(d, 5))).toMatchObject({ at: 5, data: { customWords: ['Minecraft'] } })
    expect(fromDoc({ payload: '{trasig' })).toBeNull()
    expect(() => toDoc({ ...d, customWords: Array.from({ length: 30000 }, (_, i) => `ord ${i}`) }, 1)).toThrow()
    expect(remoteWins(1, 2)).toBe(true)
    expect(remoteWins(2, 2)).toBe(false)
  })
  it('pågående runda', () => {
    const r = make()
    if ('error' in r) throw new Error(r.error)
    saveSession({ round: r, players, strokes: [], turn: 0, phase: { kind: 'draw' } })
    expect(loadSession<{ turn: number }>()?.turn).toBe(0)
    saveSession(null)
    expect(loadSession()).toBeNull()
    localStorage.setItem('fakeartist.session.v1', JSON.stringify({ players, round: { word: 1 } }))
    expect(loadSession()).toBeNull()
  })
})
