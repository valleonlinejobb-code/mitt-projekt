import { beforeEach, describe, expect, it } from 'vitest'
import { fromDoc, remoteWins, toDoc } from './cloud'
import {
  DEFAULT_SETTINGS,
  applyResult,
  checkWin,
  createRoles,
  decideVote,
  emptyPicks,
  mafiaCount,
  mixFor,
  partnersOf,
  resolveNight,
  type Player,
  type Roles,
} from './game'
import { defaultSaved, loadSession, loadStored, sanitize, saveSession, saveStored } from './storage'

const mk = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }))
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return (seed - 1) / 2147483646
}

describe('roller', () => {
  it('maffiaantal växer med spelarantal', () => {
    expect([4, 6, 7, 10, 11, 16].map(mafiaCount)).toEqual([1, 1, 2, 2, 3, 3])
  })
  it('alltid minst en vanlig medborgare och rätt summa', () => {
    for (let n = 4; n <= 16; n++)
      for (const doctor of [true, false])
        for (const police of [true, false]) {
          const m = mixFor(n, { doctor, police })
          expect(m.mafia + m.doctor + m.police + m.citizen).toBe(n)
          expect(m.citizen).toBeGreaterThanOrEqual(1)
        }
  })
  it('delar ut exakt rätt roller', () => {
    const r = createRoles(mk(8), DEFAULT_SETTINGS, seeded(3)) as Roles
    const c = Object.values(r)
    expect(c.filter((x) => x === 'mafia')).toHaveLength(2)
    expect(c.filter((x) => x === 'doctor')).toHaveLength(1)
    expect(c.filter((x) => x === 'police')).toHaveLength(1)
    const mafia = Object.keys(r).filter((id) => r[id] === 'mafia')
    expect(partnersOf(r, mafia[0])).toEqual([mafia[1]])
  })
  it('felmeddelande vid för få eller många', () => {
    expect('error' in (createRoles(mk(3), DEFAULT_SETTINGS) as object)).toBe(true)
    expect('error' in (createRoles(mk(17), DEFAULT_SETTINGS) as object)).toBe(true)
  })
})

describe('natten', () => {
  it('flest val tas, doktorn räddar rätt person', () => {
    const p = emptyPicks()
    p.mafia = { m1: 'a', m2: 'a', m3: 'b' }
    expect(resolveNight(p)).toMatchObject({ killed: 'a', saved: false })
    p.save = 'a'
    expect(resolveNight(p)).toMatchObject({ killed: null, saved: true, target: 'a' })
    p.save = 'b'
    expect(resolveNight(p).killed).toBe('a')
  })
  it('lika lottas mellan de lika', () => {
    const p = emptyPicks()
    p.mafia = { m1: 'a', m2: 'b' }
    const seen = new Set<string | null>()
    for (let i = 1; i < 40; i++) seen.add(resolveNight(p, seeded(i * 104729)).killed)
    expect([...seen].sort()).toEqual(['a', 'b'])
  })
  it('inget offer utan maffiaval', () => {
    expect(resolveNight(emptyPicks()).killed).toBeNull()
  })
})

describe('vinst och röst', () => {
  const roles: Roles = { a: 'mafia', b: 'citizen', c: 'citizen', d: 'doctor' }
  it('checkWin', () => {
    expect(checkWin(roles, ['a', 'b', 'c', 'd'])).toBeNull()
    expect(checkWin(roles, ['b', 'c', 'd'])).toBe('town')
    expect(checkWin(roles, ['a', 'b'])).toBe('mafia')
    expect(checkWin(roles, ['a', 'b', 'c'])).toBeNull()
  })
  it('decideVote', () => {
    expect(decideVote({ x: 'a', y: 'a', z: 'b' }, false)).toEqual({ kind: 'out', playerId: 'a' })
    expect(decideVote({ x: 'a', y: 'b' }, false)).toMatchObject({ kind: 'runoff' })
    expect(decideVote({ x: 'a', y: 'b' }, true)).toEqual({ kind: 'none' })
  })
  it('statistik per namn', () => {
    const pl = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]
    const s = applyResult({}, pl, { a: 'mafia', b: 'citizen' }, 'mafia')
    expect(s.A).toEqual({ games: 1, wins: 1, asMafia: 1, mafiaWins: 1 })
    expect(s.B.wins).toBe(0)
  })
})

describe('sparning', () => {
  beforeEach(() => localStorage.clear())
  it('rundtur och reparation', () => {
    saveStored({ ...defaultSaved(), roundsPlayed: 3 }, 9)
    expect(loadStored()).toMatchObject({ savedAt: 9, data: { roundsPlayed: 3 } })
    localStorage.setItem('mafia.v1', '{trasig')
    expect(loadStored().data.players.length).toBeGreaterThanOrEqual(4)
    expect(sanitize({ settings: { voteMode: 'knas', doctor: 'x' } }).settings).toEqual(DEFAULT_SETTINGS)
  })
  it('moln', () => {
    expect(fromDoc(toDoc(defaultSaved(), 4))?.at).toBe(4)
    expect(fromDoc({ payload: 'x' })).toBeNull()
    expect(remoteWins(1, 2)).toBe(true)
  })
  it('pågående spel', () => {
    const players = mk(5)
    saveSession({ players, roles: { p0: 'mafia' }, alive: ['p0'], night: 1, phase: { kind: 'reveal', index: 0 } })
    expect(loadSession<{ night: number }>()?.night).toBe(1)
    localStorage.setItem('mafia.session.v1', '{"players":[]}')
    expect(loadSession()).toBeNull()
  })
})
