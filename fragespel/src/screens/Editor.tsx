import { useState } from 'react'
import { Button, Screen, Sheet } from '../components/ui'
import { allCategories, builtinCategories, newId, usable, type Category, type Library, type Question } from '../lib/game'

/** Felaktiga alternativ för en fråga. Hopfällt tills man öppnar det. */
function Choices({ q, onChange }: { q: Question; onChange: (p: Partial<Question>) => void }) {
  const [open, setOpen] = useState(false)
  const wrong = q.wrong ?? []
  const count = wrong.filter((w) => w.trim()).length
  return (
    <div>
      <button aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-9 rounded-lg px-1 text-sm font-semibold text-mute hover:text-ivory">
        {open ? '▾' : '▸'} {count ? `${count} felaktiga alternativ` : 'Lägg till alternativ'}{q.always ? ', visas alltid' : ''}
      </button>
      {open && (
        <div className="space-y-1">
          {[0, 1, 2].map((i) => (
            <input
              key={i}
              aria-label={`Fel alternativ ${i + 1}`}
              placeholder={`Fel alternativ ${i + 1}`}
              value={wrong[i] ?? ''}
              onChange={(e) => {
                const next = [0, 1, 2].map((j) => (j === i ? e.target.value : (wrong[j] ?? '')))
                onChange({ wrong: next })
              }}
              className="w-full rounded-xl bg-panel-2 px-3 py-2 outline-none focus:ring-2 focus:ring-gold"
            />
          ))}
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" checked={!!q.always} onChange={(e) => onChange({ always: e.target.checked })} className="size-5 accent-[#ffc94a]" />
            Ställ alltid som alternativfråga
          </label>
        </div>
      )}
    </div>
  )
}

/** Frågebiblioteket: ändra inbyggda kategorier eller skapa egna. Allt sparas direkt. */
export function Editor({ library, onChange, onBack }: { library: Library; onChange: (l: Library) => void; onBack: () => void }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<'delete' | 'reset' | null>(null)
  const all = allCategories(library)
  const cat = all.find((c) => c.id === openId)

  const put = (c: Category) =>
    onChange(
      c.custom
        ? { ...library, custom: library.custom.map((x) => (x.id === c.id ? c : x)) }
        : { ...library, edits: { ...library.edits, [c.id]: c } },
    )
  const create = () => {
    const id = newId()
    const c: Category = {
      id,
      name: 'Ny kategori',
      custom: true,
      questions: [1, 2, 3, 4, 5].map((level) => ({ id: newId(), level, q: '', a: '' })),
    }
    onChange({ ...library, custom: [...library.custom, c] })
    setOpenId(id)
  }

  if (cat) {
    const setQ = (id: string, p: Partial<Question>) => put({ ...cat, questions: cat.questions.map((q) => (q.id === id ? { ...q, ...p } : q)) })
    const ready = cat.questions.filter(usable).length
    return (
      <Screen key={cat.id}>
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" className="px-3" onClick={() => setOpenId(null)}>‹ Kategorier</Button>
          <span className="text-sm text-mute">{ready} frågor klara</span>
        </div>
        <label htmlFor="cat-name" className="mt-3 text-sm text-mute">Kategorins namn</label>
        <input
          id="cat-name"
          value={cat.name}
          maxLength={28}
          onChange={(e) => put({ ...cat, name: e.target.value })}
          onFocus={(e) => cat.name === 'Ny kategori' && e.target.select()}
          className="mt-1 h-12 w-full rounded-2xl border border-line bg-panel-2 px-4 font-display text-xl font-bold outline-none focus:border-mute"
        />
        {ready < 3 && <p className="mt-2 text-sm text-signal">Fyll i minst 3 frågor med svar för att kategorin ska kunna spelas, 5 för en full tavla.</p>}

        {[1, 2, 3, 4, 5].map((level) => (
          <section key={level} className="mt-5">
            <h2 className="mb-2 flex items-baseline justify-between">
              <span className="font-display text-lg font-bold text-gold">{level * 100} poäng</span>
              <span className="text-xs text-mute">{['Lättast', 'Lätt', 'Lagom', 'Svår', 'Svårast'][level - 1]}</span>
            </h2>
            <ul className="space-y-2">
              {cat.questions.filter((q) => q.level === level).map((q) => (
                <li key={q.id} className="flex gap-2 rounded-2xl bg-panel p-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <textarea
                      aria-label={`Fråga, ${level * 100} poäng`}
                      placeholder="Fråga"
                      rows={2}
                      value={q.q}
                      onChange={(e) => setQ(q.id, { q: e.target.value })}
                      className="w-full rounded-xl bg-panel-2 px-3 py-2 outline-none focus:ring-2 focus:ring-gold"
                    />
                    <input
                      aria-label={`Svar, ${level * 100} poäng`}
                      placeholder="Svar"
                      value={q.a}
                      onChange={(e) => setQ(q.id, { a: e.target.value })}
                      className="w-full rounded-xl bg-panel-2 px-3 py-2 font-semibold text-gold outline-none focus:ring-2 focus:ring-gold"
                    />
                    <Choices q={q} onChange={(p) => setQ(q.id, p)} />
                  </div>
                  <button
                    aria-label={`Ta bort frågan ${q.q || '(tom)'}`}
                    onClick={() => put({ ...cat, questions: cat.questions.filter((x) => x.id !== q.id) })}
                    className="w-11 shrink-0 rounded-xl text-2xl text-mute hover:bg-panel-2 hover:text-signal"
                  >
                    −
                  </button>
                </li>
              ))}
            </ul>
            <button
              onClick={() => put({ ...cat, questions: [...cat.questions, { id: newId(), level, q: '', a: '' }] })}
              className="mt-1 min-h-10 rounded-xl px-3 text-sm font-semibold text-mute hover:bg-panel-2 hover:text-ivory"
            >
              + Fråga för {level * 100}
            </button>
          </section>
        ))}

        <div className="mt-8 grid gap-2">
          <Button variant="primary" onClick={() => setOpenId(null)}>Klar</Button>
          {cat.custom ? (
            <Button variant="danger" onClick={() => setConfirm('delete')}>Ta bort kategorin</Button>
          ) : (
            library.edits[cat.id] && <Button onClick={() => setConfirm('reset')}>Återställ originalfrågorna</Button>
          )}
        </div>

        <Sheet open={!!confirm} onClose={() => setConfirm(null)} title={confirm === 'delete' ? 'Ta bort kategorin?' : 'Återställ originalet?'}>
          <p className="text-mute">{confirm === 'delete' ? `${cat.name} och alla dess frågor försvinner.` : `Dina ändringar i ${cat.name} försvinner.`}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button onClick={() => setConfirm(null)}>Avbryt</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (confirm === 'delete') {
                  onChange({ ...library, custom: library.custom.filter((c) => c.id !== cat.id) })
                  setOpenId(null)
                } else {
                  const edits = { ...library.edits }
                  delete edits[cat.id]
                  onChange({ ...library, edits })
                }
                setConfirm(null)
              }}
            >
              {confirm === 'delete' ? 'Ta bort' : 'Återställ'}
            </Button>
          </div>
        </Sheet>
      </Screen>
    )
  }

  const item = (c: Category) => (
    <li key={c.id}>
      <button onClick={() => setOpenId(c.id)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-panel px-4 py-3 text-left hover:bg-panel-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{c.name || 'Utan namn'}</span>
          <span className="block text-sm text-mute">
            {c.questions.filter(usable).length} frågor{library.edits[c.id] ? ', ändrad' : ''}
          </span>
        </span>
        <span aria-hidden="true" className="text-xl text-mute">›</span>
      </button>
    </li>
  )
  const builtin = builtinCategories().map((c) => library.edits[c.id] ?? c)
  return (
    <Screen>
      <div className="flex items-center justify-between">
        <Button variant="ghost" className="px-3" onClick={onBack}>‹ Start</Button>
      </div>
      <h1 className="mt-2 font-display text-3xl font-extrabold">Frågor</h1>
      <p className="text-mute">Tryck på en kategori för att se och ändra frågorna.</p>
      <Button variant="primary" className="mt-4" onClick={create}>+ Ny egen kategori</Button>
      {library.custom.length > 0 && (
        <>
          <h2 className="mt-6 mb-2 font-display text-lg font-bold">Dina kategorier</h2>
          <ul className="space-y-2">{library.custom.map(item)}</ul>
        </>
      )}
      <h2 className="mt-6 mb-2 font-display text-lg font-bold">Inbyggda</h2>
      <ul className="grid gap-2 sm:grid-cols-2">{builtin.map(item)}</ul>
    </Screen>
  )
}
