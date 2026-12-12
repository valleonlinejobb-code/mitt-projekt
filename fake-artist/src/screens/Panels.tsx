import { useState } from 'react'
import { Button, Label, Row, Segmented, Sheet, Toggle, cx } from '../components/ui'
import { MAX_PLAYERS, normalize, parseWords, type Category, type Player, type Settings, type Stats } from '../lib/game'

type Common = { open: boolean; onClose: () => void }

export function CategoriesPanel({
  open,
  onClose,
  categories,
  settings,
  onSettings,
  customWords,
  onCustomWords,
}: Common & {
  categories: Category[]
  settings: Settings
  onSettings: (s: Settings) => void
  customWords: string[]
  onCustomWords: (w: string[]) => void
}) {
  const [text, setText] = useState('')
  const all = settings.categoryIds.length === 0
  const isOn = (id: string) => all || settings.categoryIds.includes(id)

  const toggle = (id: string) => {
    const current = all ? categories.map((c) => c.id) : settings.categoryIds
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
    if (next.length === 0) return // minst en kategori måste vara vald
    onSettings({ ...settings, categoryIds: next.length === categories.length ? [] : next })
  }

  const addWords = () => {
    const incoming = parseWords(text)
    if (!incoming.length) return
    const have = new Set(customWords.map(normalize))
    onCustomWords([...customWords, ...incoming.filter((w) => !have.has(normalize(w)))])
    setText('')
  }

  return (
    <Sheet open={open} onClose={onClose} title="Kategorier och ord">
      <p className="text-sm text-mute">Ordet slumpas från de kategorier du väljer. Alla ord går att rita.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => toggle(c.id)}
            aria-pressed={isOn(c.id)}
            className={cx('rounded-2xl border px-3 py-3 text-left transition', isOn(c.id) ? 'border-brass/60 bg-brass/10' : 'border-line bg-panel-2 text-mute')}
          >
            <div className="font-medium">{c.name}</div>
            <div className="text-xs text-mute">{c.words.length} ord</div>
          </button>
        ))}
      </div>

      <Label>Egna ord</Label>
      <p className="text-sm text-mute">Ett ord per rad. De hamnar i kategorin &quot;Egna ord&quot; och sparas på ditt konto.</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        aria-label="Nya egna ord, ett per rad"
        placeholder={'Till exempel:\nMinecraft\nLärarens bil'}
        className="mt-2 w-full rounded-2xl border border-line bg-panel-2 p-3 outline-none placeholder:text-mute/60 focus:border-mute"
      />
      <Button className="mt-2 w-full" disabled={!parseWords(text).length} onClick={addWords}>
        Lägg till ord
      </Button>

      {customWords.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Dina egna ord">
          {customWords.map((w) => (
            <li key={w} className="flex items-center gap-1 rounded-full bg-panel-2 py-1 pr-1 pl-3 text-sm">
              {w}
              <button
                aria-label={`Ta bort ${w}`}
                onClick={() => onCustomWords(customWords.filter((x) => x !== w))}
                className="grid size-7 place-items-center rounded-full text-mute hover:bg-line hover:text-signal"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}

export function SettingsPanel({ open, onClose, settings, onSettings }: Common & { settings: Settings; onSettings: (s: Settings) => void }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onSettings({ ...settings, [k]: v })
  return (
    <Sheet open={open} onClose={onClose} title="Inställningar">
      <div className="divide-y divide-line">
        <div className="py-3">
          <div className="mb-2 font-medium">Hur ritar man?</div>
          <Segmented
            label="Ritläge"
            value={settings.mode}
            onChange={(v) => set('mode', v)}
            options={[
              { value: 'line', label: 'En linje' },
              { value: 'ink', label: 'Bläckbudget' },
            ]}
          />
          <p className="mt-2 text-sm text-mute">
            {settings.mode === 'line'
              ? 'Varje tur är ett enda streck utan att lyfta fingret.'
              : 'Varje tur får lika mycket bläck. Det går att dela upp i flera korta streck.'}
          </p>
        </div>
        <div className="py-3">
          <div className="mb-2 font-medium">Röstning</div>
          <Segmented
            label="Röstning"
            value={settings.voteMode}
            onChange={(v) => set('voteMode', v)}
            options={[
              { value: 'open', label: 'Alla pekar' },
              { value: 'secret', label: 'Hemligt' },
            ]}
          />
        </div>
        <Row label="Sista chansen" hint="Den avslöjade falska får gissa ordet.">
          <Toggle label="Sista chansen" on={settings.lastGuess} onChange={(v) => set('lastGuess', v)} />
        </Row>
        <Row label="Ljud">
          <Toggle label="Ljud" on={settings.sound} onChange={(v) => set('sound', v)} />
        </Row>
        <Row label="Vibration">
          <Toggle label="Vibration" on={settings.vibration} onChange={(v) => set('vibration', v)} />
        </Row>
      </div>
    </Sheet>
  )
}

export function RulesPanel({ open, onClose }: Common) {
  return (
    <Sheet open={open} onClose={onClose} title="Så spelar ni">
      <ol className="list-decimal space-y-3 pl-5 text-[15px] leading-relaxed">
        <li>
          Alla får ett ord att rita, utom <b className="text-signal">den falska konstnären</b> som bara får veta kategorin.
        </li>
        <li>Ni turas om att rita ett streck i samma teckning, var och en i sin färg. Gå flera varv.</li>
        <li>Den falska ritar också och försöker se ut att veta vad det är, utan att avslöja sig.</li>
        <li>Rösta på vem ni tror är den falska. Flest röster blir anklagad.</li>
        <li>
          Var det fel person vinner <b>den falska</b> (+{2} poäng). Var det rätt person får den en sista chans att gissa ordet. Gissar den fel
          vinner <b>alla andra</b> (+{1} poäng var).
        </li>
      </ol>
      <p className="mt-4 text-sm text-mute">Tips: rita inte för tydligt, så att den falska inte hänger på. Men inte för luddigt heller, då ser ni själva misstänkta ut.</p>
      <p className="mt-2 text-sm text-mute">Spelar mellan 3 och {MAX_PLAYERS}.</p>
    </Sheet>
  )
}

export function StatsPanel({ open, onClose, stats, players, onReset }: Common & { stats: Stats; players: Player[]; onReset: () => void }) {
  const names = Array.from(new Set([...players.map((p) => p.name), ...Object.keys(stats)]))
  const rows = names.map((n) => ({ n, s: stats[n] })).filter((r) => r.s)
  rows.sort((a, b) => b.s.points - a.s.points)
  return (
    <Sheet open={open} onClose={onClose} title="Statistik" footer={rows.length ? <Button variant="danger" className="w-full" onClick={onReset}>Nollställ statistiken</Button> : undefined}>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-mute">Ingen statistik än. Spela en runda så dyker den upp här.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-xs tracking-wider text-mute uppercase">
            <tr>
              <th className="py-2 text-left font-medium">Spelare</th>
              <th className="font-medium">Rundor</th>
              <th className="font-medium">Som falsk</th>
              <th className="font-medium">Poäng</th>
            </tr>
          </thead>
          <tbody className="text-center tabular-nums">
            {rows.map(({ n, s }) => (
              <tr key={n} className="border-t border-line">
                <td className="py-2.5 text-left font-medium">{n}</td>
                <td>{s.rounds}</td>
                <td>
                  {s.fakeWins}/{s.asFake}
                </td>
                <td className="font-display text-base font-bold">{s.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Sheet>
  )
}
