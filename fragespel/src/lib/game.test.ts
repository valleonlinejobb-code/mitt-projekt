import { describe, expect, it } from 'vitest'
import { BANK } from '../data/bank'
import {
  DEFAULT_SETTINGS, adjust, builtinCategories, cellKey, createGame, finishFinal, levelFor, ranking, resolveCell, scores,
  splitIntoTeams, undo, wrongOf, type Game, type Team,
} from './game'
import { sanitize } from './storage'

const teams: Team[] = ['a', 'b', 'c'].map((id, i) => ({ id, name: id, color: i, members: [] }))
const lib = { custom: [], edits: {} }
const seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647)
const make = (over = {}) => createGame(teams, { ...DEFAULT_SETTINGS, ...over }, lib, [], seeded(42))!

describe('bank', () => {
  it('varje kategori har unika id, minst tre frågor per nivå, alternativ och inga dubbletter', () => {
    expect(new Set(BANK.map((c) => c.id)).size).toBe(BANK.length)
    for (const c of builtinCategories()) {
      for (let l = 1; l <= 5; l++) expect(c.questions.filter((q) => q.level === l).length, `${c.id} ${l}`).toBeGreaterThanOrEqual(3)
      for (const q of c.questions) {
        expect(q.q && q.a).toBeTruthy()
        const w = wrongOf(q)
        expect(w.length, q.q).toBe(q.always ? 1 : 3)
      }
    }
  })
  it('ingen fråga förekommer två gånger', () => {
    const all = builtinCategories().flatMap((c) => c.questions.map((q) => q.q))
    expect(all.filter((q, i) => all.indexOf(q) !== i)).toEqual([])
  })
})

describe('alternativfrågor', () => {
  const drawn = (choices: 'off' | 'some' | 'half' | 'all') => make({ choices, picked: ['film', 'musik', 'spel', 'geo', 'djur'] }).boards[0].cells
  it('av ger inga, alla ger alla, hälften ger hälften', () => {
    expect(drawn('off').filter((c) => c.options).length).toBe(0)
    expect(drawn('all').filter((c) => c.options).length).toBe(25)
    expect(drawn('half').filter((c) => c.options).length).toBe(13)
  })
  it('alternativen innehåller rätt svar en gång', () => {
    for (const c of drawn('all')) expect(c.options!.filter((o) => o === c.q.a).length).toBe(1)
  })
  it('sant eller falskt har alltid alternativ, även när det är av', () => {
    const cells = make({ choices: 'off', picked: ['sant'], cats: 3 }).boards[0]
    const i = cells.categories.findIndex((c) => c.id === 'sant')
    expect(cells.cells.filter((c) => c.cat === i).every((c) => c.options?.join() === 'Sant,Falskt')).toBe(true)
  })
  it('egna alternativ sparas', () => {
    const s = sanitize({ library: { custom: [{ id: 'x', name: 'N', questions: [{ q: 'a', a: 'b', level: 1, wrong: ['c', 'd'], always: true }] }] } })
    expect(s.library.custom[0].questions[0]).toMatchObject({ wrong: ['c', 'd'], always: true })
  })
})

describe('tavlan', () => {
  it('rätt storlek, stigande värden, inga dubbletter och en dubbelchans', () => {
    const g = make()
    const b = g.boards[0]
    expect(b.categories.length).toBe(5)
    expect(b.cells.length).toBe(25)
    expect(new Set(b.cells.map((c) => c.q.id)).size).toBe(25)
    expect(b.cells.filter((c) => c.double).length).toBe(1)
    expect(b.cells.find((c) => c.double)!.row).toBeGreaterThan(0)
    expect(b.cells.filter((c) => c.cat === 0).map((c) => c.value)).toEqual([100, 200, 300, 400, 500])
    expect(g.final).not.toBeNull()
    expect(b.cells.some((c) => c.q.id === g.final!.q.id)).toBe(false)
  })
  it('rond två har dubbla värden, andra kategorier och två dubbelchanser', () => {
    const g = make({ rounds: 2 })
    expect(g.boards[1].cells[0].value).toBe(200)
    expect(g.boards[1].cells.filter((c) => c.double).length).toBe(2)
    const first = g.boards[0].categories.map((c) => c.id)
    expect(g.boards[1].categories.some((c) => first.includes(c.id))).toBe(false)
  })
  it('valda kategorier kommer med', () => {
    const g = make({ picked: ['djur', 'mat'] })
    const ids = g.boards[0].categories.map((c) => c.id)
    expect(ids).toContain('djur')
    expect(ids).toContain('mat')
  })
  it('nivåer för 3 rader', () => expect([0, 1, 2].map((r) => levelFor(r, 3))).toEqual([1, 3, 5]))
  it('egna kategorier och ändringar används', () => {
    const own = { id: 'x', name: 'Vi', custom: true, questions: [1, 2, 3].map((l) => ({ id: `x${l}`, level: l, q: 'q', a: 'a' })) }
    const g = createGame(teams, { ...DEFAULT_SETTINGS, rows: 3, picked: ['x'] }, { custom: [own], edits: {} }, [], seeded(3))!
    expect(g.boards[0].categories.map((c) => c.id)).toContain('x')
  })
})

describe('poäng', () => {
  const first = (g: Game) => g.boards[0].cells[0]
  it('rätt och fel ger plus och minus, turen går till vinnaren', () => {
    const g = resolveCell(make(), first(make()), { a: -1, c: 1 })
    expect(scores(g)).toEqual({ a: -100, b: 0, c: 100 })
    expect(g.chooser).toBe(2)
  })
  it('utan minuspoäng', () => {
    const g0 = make({ minus: false })
    expect(scores(resolveCell(g0, first(g0), { a: -1 })).a).toBe(0)
  })
  it('satsning, manuell ändring och ångra', () => {
    const g0 = make()
    let g = resolveCell(g0, first(g0), { b: 1 }, 700)
    g = adjust(g, 'a', 50)
    expect(scores(g)).toEqual({ a: 50, b: 700, c: 0 })
    g = undo(undo(g))
    expect(scores(g)).toEqual({ a: 0, b: 0, c: 0 })
    expect(g.used).toEqual([])
    expect(g.chooser).toBe(0)
  })
  it('tom tavla går till final, sedan slut; ångra öppnar igen', () => {
    let g = make()
    for (const c of g.boards[0].cells) g = resolveCell(g, c, { a: 1 })
    expect(g.phase).toBe('final')
    g = finishFinal(g, { a: true }, { a: 500, b: 200 })
    expect(g.phase).toBe('over')
    expect(scores(g).b).toBe(-200)
    expect(ranking(g)[0].team.id).toBe('a')
    g = undo(g)
    expect(g.phase).toBe('final')
  })
  it('sista brickan i rond ett går till rond två', () => {
    let g = make({ rounds: 2 })
    for (const c of g.boards[0].cells) g = resolveCell(g, c, {})
    expect(g.round).toBe(1)
    expect(g.used.includes(cellKey(0, g.boards[0].cells[0]))).toBe(true)
  })
})

describe('lag och sparning', () => {
  it('delar in jämnt', () => {
    const t = splitIntoTeams(['1', '2', '3', '4', '5', '6', '7'], 3, seeded(5))
    expect(t.map((x) => x.length).sort()).toEqual([2, 2, 3])
    expect(t.flat().sort()).toEqual(['1', '2', '3', '4', '5', '6', '7'])
  })
  it('sanitize klarar skräp och bevarar bibliotek', () => {
    expect(sanitize('skräp').teams.length).toBe(2)
    const s = sanitize({ library: { custom: [{ id: 'x', name: 'N', questions: [{ q: 'a', a: 'b', level: 9 }] }, null], edits: { film: { id: 'fel' } } } })
    expect(s.library.custom[0].questions[0].level).toBe(5)
    expect(Object.keys(s.library.edits)).toEqual([])
  })
})
