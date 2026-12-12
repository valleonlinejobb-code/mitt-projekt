import { beforeEach, describe, expect, it } from 'vitest'
import { fromDoc, remoteWins, toDoc } from './cloud'
import {
  BUILTIN_ROLES,
  DEFAULT_SETTINGS,
  allRoles,
  applyResult,
  checkWin,
  cleanRole,
  createRoles,
  decideVote,
  emptyPicks,
  mafiaCount,
  mixFor,
  partnersOf,
  resolveNight,
  validateMix,
  type Player,
  type RoleDef,
  type Roles,
} from './game'
import { defaultSaved, loadSession, loadStored, sanitize, saveSession, saveStored } from './storage'

const mk = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }))
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return (seed - 1) / 2147483646
}
const counts = { mafia: 1, doctor: 1, police: 1 }
const bodyguard: RoleDef = { id: 'bg', name: 'Bodyguard', text: 'Skyddar.', team: 'town', ability: 'save' }
const spy: RoleDef = { id: 'spy', name: 'Spion', text: 'Hjälper maffian.', team: 'mafia', ability: 'none' }

describe('roller', () => {
  it('maffiaantal växer med spelarantal', () => {
    expect([4, 6, 7, 10, 11, 16].map(mafiaCount)).toEqual([1, 1, 2, 2, 3, 3])
  })
  it('auto: alltid minst en medborgare och rätt summa', () => {
    for (let n = 4; n <= 16; n++) {
      const m = mixFor(n, { autoMix: true }, [], counts)
      expect(Object.values(m).reduce((a, b) => a + b, 0)).toBe(n)
      expect(m.citizen).toBeGreaterThanOrEqual(1)
    }
  })
  it('delar ut exakt rätt roller i auto-läge', () => {
    const r = createRoles(mk(8), DEFAULT_SETTINGS, [], counts, seeded(3)) as Roles
    const c = Object.values(r)
    expect(c.filter((x) => x === 'mafia')).toHaveLength(2)
    expect(c.filter((x) => x === 'doctor')).toHaveLength(1)
    expect(c.filter((x) => x === 'police')).toHaveLength(1)
    const mafia = Object.keys(r).filter((id) => r[id] === 'mafia')
    expect(partnersOf(r, BUILTIN_ROLES, mafia[0])).toEqual([mafia[1]])
  })
  it('manuellt: egna antal gäller, egna roller används', () => {
    const settings = { ...DEFAULT_SETTINGS, autoMix: false }
    const c = { mafia: 2, doctor: 0, police: 1, bg: 2, spy: 1 }
    const m = mixFor(9, settings, [bodyguard, spy], c)
    expect(m).toMatchObject({ mafia: 2, doctor: 0, police: 1, bg: 2, spy: 1, citizen: 3 })
    const r = createRoles(mk(9), settings, [bodyguard, spy], c, seeded(11)) as Roles
    const got = Object.values(r).reduce<Record<string, number>>((a, x) => ({ ...a, [x]: (a[x] ?? 0) + 1 }), {})
    expect(got).toMatchObject({ mafia: 2, police: 1, bg: 2, spy: 1, citizen: 3 })
    expect(got.doctor).toBeUndefined()
  })
  it('spion i maffialaget känner maffian och räknas som maffia', () => {
    const defs = allRoles([spy])
    const roles: Roles = { a: 'mafia', b: 'spy', c: 'citizen', d: 'citizen', e: 'citizen' }
    expect(partnersOf(roles, defs, 'b')).toEqual(['a'])
    expect(partnersOf(roles, defs, 'c')).toEqual([])
    expect(checkWin(roles, defs, ['a', 'b', 'c'])).toBe('mafia')
    expect(checkWin(roles, defs, ['a', 'b', 'c', 'd', 'e'])).toBeNull()
  })
  it('felmeddelande för omöjliga fördelningar', () => {
    const settings = { ...DEFAULT_SETTINGS, autoMix: false }
    const defs = allRoles([])
    const err = (n: number, c: Record<string, number>) => validateMix(n, mixFor(n, settings, [], c), defs)
    expect(err(3, counts)).toMatch(/Minst 4/)
    expect(err(17, counts)).toMatch(/Högst 16/)
    expect(err(5, { mafia: 3, doctor: 2, police: 1 })).toMatch(/fler roller än spelare/)
    expect(err(6, { mafia: 0, doctor: 1, police: 1 })).toMatch(/Minst en maffia/)
    expect(err(6, { mafia: 3, doctor: 0, police: 0 })).toMatch(/för stor/)
    expect(err(6, counts)).toBeNull()
    expect('error' in (createRoles(mk(3), DEFAULT_SETTINGS, [], counts) as object)).toBe(true)
  })
  it('städar egna roller', () => {
    expect(cleanRole({ id: 'x', name: '  ' })).toBeNull()
    expect(cleanRole({ id: 'x', name: 'Ab', team: 'knas' as never, ability: 'knas' as never })).toMatchObject({ team: 'town', ability: 'none', text: 'Egen roll.' })
    expect(cleanRole({ id: 'x', name: 'A'.repeat(60) })!.name).toHaveLength(24)
  })
})

describe('natten', () => {
  it('flest val tas, en räddning av rätt person räcker', () => {
    const p = emptyPicks()
    p.kills = { m1: 'a', m2: 'a', m3: 'b' }
    expect(resolveNight(p)).toMatchObject({ killed: 'a', saved: false })
    p.saves = ['x', 'a']
    expect(resolveNight(p)).toMatchObject({ killed: null, saved: true, target: 'a' })
    p.saves = ['b']
    expect(resolveNight(p).killed).toBe('a')
  })
  it('lika lottas mellan de lika', () => {
    const p = emptyPicks()
    p.kills = { m1: 'a', m2: 'b' }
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
    expect(checkWin(roles, BUILTIN_ROLES, ['a', 'b', 'c', 'd'])).toBeNull()
    expect(checkWin(roles, BUILTIN_ROLES, ['b', 'c', 'd'])).toBe('town')
    expect(checkWin(roles, BUILTIN_ROLES, ['a', 'b'])).toBe('mafia')
  })
  it('decideVote', () => {
    expect(decideVote({ x: 'a', y: 'a', z: 'b' }, false)).toEqual({ kind: 'out', playerId: 'a' })
    expect(decideVote({ x: 'a', y: 'b' }, false)).toMatchObject({ kind: 'runoff' })
    expect(decideVote({ x: 'a', y: 'b' }, true)).toEqual({ kind: 'none' })
  })
  it('statistik per namn, maffialaget räknas som maffia', () => {
    const pl = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]
    const s = applyResult({}, pl, { a: 'mafia', b: 'spy', c: 'citizen' }, allRoles([spy]), 'mafia')
    expect(s.A).toEqual({ games: 1, wins: 1, asMafia: 1, mafiaWins: 1 })
    expect(s.B.asMafia).toBe(1)
    expect(s.C.wins).toBe(0)
  })
})

describe('sparning', () => {
  beforeEach(() => localStorage.clear())
  it('egna roller och antal sparas lokalt och i molnet', () => {
    const d = { ...defaultSaved(), customRoles: [bodyguard], counts: { ...counts, bg: 2 } }
    saveStored(d, 9)
    const l = loadStored()
    expect(l.savedAt).toBe(9)
    expect(l.data.customRoles).toEqual([bodyguard])
    expect(l.data.counts.bg).toBe(2)
    const c = fromDoc(toDoc(d, 4))!
    expect(c.at).toBe(4)
    expect(c.data.customRoles[0].name).toBe('Bodyguard')
    expect(c.data.counts.bg).toBe(2)
  })
  it('trasiga roller och antal repareras', () => {
    const s = sanitize({
      customRoles: [{ id: 'mafia', name: 'Fusk' }, { id: 'ok', name: 'Bra', team: 'mafia', ability: 'kill' }, { id: 'ok', name: 'Dubblett' }, 5, null, { name: 'utan id' }],
      counts: { mafia: -1, ok: 2, okänd: 3, doctor: 'x' },
    })
    expect(s.customRoles.map((r) => r.id)).toEqual(['ok'])
    expect(s.counts).toMatchObject({ mafia: 1, ok: 2, doctor: 1 })
    expect(s.counts.okänd).toBeUndefined()
  })
  it('rundtur och reparation', () => {
    saveStored({ ...defaultSaved(), roundsPlayed: 3 }, 9)
    expect(loadStored().data.roundsPlayed).toBe(3)
    localStorage.setItem('mafia.v1', '{trasig')
    expect(loadStored().data.players.length).toBeGreaterThanOrEqual(4)
    expect(sanitize({ settings: { voteMode: 'knas', autoMix: 'x' } }).settings).toEqual(DEFAULT_SETTINGS)
  })
  it('moln', () => {
    expect(fromDoc({ payload: 'x' })).toBeNull()
    expect(remoteWins(1, 2)).toBe(true)
  })
  it('pågående spel', () => {
    saveSession({ players: mk(5), roles: { p0: 'mafia' }, defs: BUILTIN_ROLES, alive: ['p0'], night: 1, phase: { kind: 'reveal', index: 0 } })
    expect(loadSession<{ night: number }>()?.night).toBe(1)
    localStorage.setItem('mafia.session.v1', '{"players":[]}')
    expect(loadSession()).toBeNull()
  })
})
