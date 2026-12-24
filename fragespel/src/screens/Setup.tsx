import { useMemo, useState } from 'react'
import { Button, Label, Row, Screen, Segmented, Sheet, Stepper, Toggle, cx } from '../components/ui'
import {
  MAX_TEAMS, TEAM_COLORS, allCategories, newId, playable, splitIntoTeams, type Settings, type Team,
} from '../lib/game'
import type { CloudStatus } from '../lib/cloud'
import type { Saved } from '../lib/storage'

const STATUS: Record<CloudStatus, string> = {
  connecting: 'Hämtar dina sparade saker …',
  saving: 'Sparar …',
  saved: 'Allt är sparat på ditt konto',
  error: 'Kunde inte spara på kontot. Det finns kvar på den här enheten.',
  off: 'Sparas bara på den här enheten',
}

export function Setup({
  data, update, onStart, onEdit, status,
}: {
  data: Saved
  update: (p: Partial<Saved>) => void
  onStart: () => boolean
  onEdit: () => void
  status: CloudStatus
}) {
  const [sheet, setSheet] = useState<null | 'split' | 'cats' | 'settings' | 'rules'>(null)
  const [error, setError] = useState('')
  const { teams, settings } = data
  const cats = useMemo(() => allCategories(data.library).filter((c) => playable(c, settings.rows)), [data.library, settings.rows])
  const picked = settings.picked.filter((id) => cats.some((c) => c.id === id))
  const set = (p: Partial<Settings>) => update({ settings: { ...settings, ...p } })
  const setTeam = (id: string, p: Partial<Team>) => update({ teams: teams.map((t) => (t.id === id ? { ...t, ...p } : t)) })
  const addTeam = () => {
    const used = new Set(teams.map((t) => t.color))
    const color = TEAM_COLORS.findIndex((_, i) => !used.has(i))
    update({ teams: [...teams, { id: newId(), name: `Lag ${teams.length + 1}`, color: Math.max(0, color), members: [] }] })
  }

  return (
    <Screen>
      <header className="pt-4 text-center">
        <h1 className="font-display text-[clamp(2.6rem,11vw,4.2rem)] leading-none font-extrabold tracking-tight">
          Fråge<span className="text-gold">duellen</span>
        </h1>
        <p className="mt-2 text-mute">Lag mot lag. Välj en bricka, svara rätt, ta poängen.</p>
      </header>

      <section className="mt-7" aria-label="Lag">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">Lag</h2>
          <button onClick={() => setSheet('split')} className="rounded-full px-3 py-2 text-sm font-semibold text-gold hover:bg-panel-2">
            Lotta spelare i lag
          </button>
        </div>
        <ul className="space-y-2">
          {teams.map((t, i) => (
            <li key={t.id} className="rounded-2xl border border-line bg-panel p-2">
              <div className="flex items-center gap-2">
                <button
                  aria-label={`Byt färg på ${t.name}`}
                  onClick={() => setTeam(t.id, { color: (t.color + 1) % TEAM_COLORS.length })}
                  className="size-10 shrink-0 rounded-xl"
                  style={{ background: TEAM_COLORS[t.color] }}
                />
                <input
                  aria-label={`Namn på lag ${i + 1}`}
                  value={t.name}
                  maxLength={24}
                  onChange={(e) => setTeam(t.id, { name: e.target.value })}
                  onFocus={(e) => e.target.select()}
                  className="h-10 min-w-0 flex-1 rounded-xl bg-transparent px-2 font-display text-lg font-bold outline-none focus:bg-panel-2"
                />
                <button
                  aria-label={`Ta bort ${t.name}`}
                  disabled={teams.length <= 1}
                  onClick={() => update({ teams: teams.filter((x) => x.id !== t.id) })}
                  className="grid size-10 place-items-center rounded-xl text-xl text-mute hover:bg-panel-2 hover:text-signal disabled:opacity-30"
                >
                  ✕
                </button>
              </div>
              {t.members.length > 0 && <p className="px-2 pt-1 pb-0.5 text-sm text-mute">{t.members.join(', ')}</p>}
            </li>
          ))}
        </ul>
        {teams.length < MAX_TEAMS && (
          <Button variant="ghost" className="mt-1 w-full border border-dashed border-line" onClick={addTeam}>
            + Lägg till lag
          </Button>
        )}
      </section>

      <section className="mt-5 grid gap-2" aria-label="Spelet">
        <MenuButton title="Kategorier" text={picked.length ? `${picked.length} valda${picked.length < settings.cats ? ', resten slumpas' : ''}` : `Slumpas från ${cats.length} stycken`} onClick={() => setSheet('cats')} />
        <MenuButton title="Frågor" text="Ändra, ta bort eller skriv egna" onClick={onEdit} />
        <MenuButton
          title="Inställningar"
          text={`${settings.cats} × ${settings.rows} brickor, ${settings.rounds === 2 ? '2 ronder' : '1 rond'}${settings.final ? ' och final' : ''}`}
          onClick={() => setSheet('settings')}
        />
      </section>

      <section className="mt-5">
        <h2 className="mb-2 font-semibold">Frågor med svarsalternativ</h2>
        <Segmented
          label="Frågor med svarsalternativ"
          value={settings.choices}
          onChange={(choices) => set({ choices })}
          options={[{ value: 'off', label: 'Inga' }, { value: 'some', label: 'Några' }, { value: 'half', label: 'Hälften' }, { value: 'all', label: 'Alla' }]}
        />
        <p className="mt-1 text-sm text-mute">Vilka frågor det blir lottas när spelet startar. Sant eller falskt har alltid alternativ.</p>
      </section>

      <div className="mt-auto pt-6">
        {error && <p role="alert" className="mb-2 text-center text-sm text-signal">{error}</p>}
        <Button
          variant="primary"
          className="min-h-14 w-full text-lg"
          onClick={() => {
            if (!onStart()) setError('Ingen kategori har tillräckligt många frågor. Lägg till frågor eller välj färre rader.')
          }}
        >
          Starta spelet
        </Button>
        <div className="mt-3 flex items-center justify-between gap-3 text-xs text-mute">
          <span aria-live="polite">{STATUS[status]}</span>
          <button onClick={() => setSheet('rules')} className="shrink-0 underline underline-offset-2">Så spelar man</button>
        </div>
      </div>

      <SplitSheet
        open={sheet === 'split'}
        onClose={() => setSheet(null)}
        players={data.players}
        onPlayers={(players) => update({ players })}
        teams={teams}
        onTeams={(t) => update({ teams: t })}
      />

      <Sheet
        open={sheet === 'cats'}
        onClose={() => setSheet(null)}
        title="Kategorier"
        footer={
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => set({ picked: [] })}>Slumpa alla</Button>
            <Button variant="primary" className="flex-1" onClick={() => setSheet(null)}>Klar</Button>
          </div>
        }
      >
        <p className="text-sm text-mute">
          Tryck på dem ni vill ha med. Om ni väljer färre än {settings.cats} lottas resten.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {cats.map((c) => {
            const on = picked.includes(c.id)
            return (
              <button
                key={c.id}
                aria-pressed={on}
                onClick={() => set({ picked: on ? picked.filter((x) => x !== c.id) : [...picked, c.id] })}
                className={cx('min-h-11 rounded-full border px-4 text-sm font-semibold', on ? 'border-gold bg-gold text-ink' : 'border-line text-ivory hover:bg-panel-2')}
              >
                {c.name}
              </button>
            )
          })}
        </div>
      </Sheet>

      <Sheet open={sheet === 'settings'} onClose={() => setSheet(null)} title="Inställningar">
        <Row label="Kategorier på tavlan"><Stepper label="kategorier" value={settings.cats} min={3} max={6} onChange={(cats) => set({ cats })} /></Row>
        <Row label="Frågor per kategori"><Stepper label="frågor per kategori" value={settings.rows} min={3} max={5} onChange={(rows) => set({ rows })} /></Row>
        <Label>Poäng per steg</Label>
        <Segmented label="Poäng per steg" value={settings.step} onChange={(step) => set({ step })} options={[{ value: 100, label: '100, 200, 300' }, { value: 200, label: '200, 400, 600' }]} />
        <Label>Ronder</Label>
        <Segmented label="Ronder" value={settings.rounds} onChange={(rounds) => set({ rounds })} options={[{ value: 1, label: 'En' }, { value: 2, label: 'Två, andra med dubbla poäng' }]} />
        <Label>Betänketid</Label>
        <Segmented label="Betänketid" value={settings.timer} onChange={(timer) => set({ timer })} options={[{ value: 0, label: 'Ingen' }, { value: 15, label: '15 s' }, { value: 30, label: '30 s' }, { value: 60, label: '60 s' }]} />
        <Row label="Minuspoäng vid fel svar"><Toggle label="Minuspoäng vid fel svar" on={settings.minus} onChange={(minus) => set({ minus })} /></Row>
        <Row label="Dubbelchans" hint="En hemlig bricka där laget satsar poäng"><Toggle label="Dubbelchans" on={settings.double} onChange={(double) => set({ double })} /></Row>
        <Row label="Finalfråga" hint="Alla lag satsar innan de ser frågan"><Toggle label="Finalfråga" on={settings.final} onChange={(final) => set({ final })} /></Row>
        <Row label="Ljud"><Toggle label="Ljud" on={settings.sound} onChange={(sound) => set({ sound })} /></Row>
      </Sheet>

      <Sheet open={sheet === 'rules'} onClose={() => setSheet(null)} title="Så spelar man">
        <ol className="list-decimal space-y-2 pl-5 text-ivory/90">
          <li>En person håller i mobilen eller datorn och läser frågorna högt. Koppla gärna till en tv.</li>
          <li>Laget vars tur det är väljer kategori och poäng.</li>
          <li>Tryck <b>Rätt</b> eller <b>Fel</b> för de lag som svarar. Flera lag kan få försöka.</li>
          <li>Det lag som svarade rätt väljer nästa bricka. Om ingen klarar den går turen vidare.</li>
          <li>Fel knapp? Använd <b>Ångra</b>, eller tryck på ett lags poäng för att ändra den.</li>
        </ol>
      </Sheet>
    </Screen>
  )
}

function MenuButton({ title, text, onClick }: { title: string; text: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-3 rounded-2xl border border-line bg-panel px-4 py-3 text-left hover:bg-panel-2">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-mute">{text}</span>
      </span>
      <span aria-hidden="true" className="text-xl text-mute">›</span>
    </button>
  )
}

function SplitSheet({
  open, onClose, players, onPlayers, teams, onTeams,
}: {
  open: boolean
  onClose: () => void
  players: string
  onPlayers: (s: string) => void
  teams: Team[]
  onTeams: (t: Team[]) => void
}) {
  const [count, setCount] = useState(Math.max(2, teams.length))
  const [done, setDone] = useState(false)
  const names = players.split(/[\n,]/).map((s) => s.trim()).filter(Boolean)
  const draw = () => {
    const groups = splitIntoTeams(names, count)
    onTeams(
      groups.map((members, i) => ({
        ...(teams[i] ?? { id: newId(), name: `Lag ${i + 1}`, color: i }),
        members,
      })),
    )
    setDone(true)
  }
  return (
    <Sheet
      open={open}
      onClose={() => { setDone(false); onClose() }}
      title="Lotta spelare i lag"
      footer={
        <div className="flex gap-2">
          <Button className="flex-1" disabled={names.length < count} onClick={draw}>{done ? 'Lotta om' : 'Lotta'}</Button>
          <Button variant="primary" className="flex-1" onClick={() => { setDone(false); onClose() }}>Klar</Button>
        </div>
      }
    >
      <label htmlFor="split-names" className="text-sm text-mute">Skriv alla namn, ett per rad eller med komma emellan</label>
      <textarea
        id="split-names"
        rows={6}
        value={players}
        onChange={(e) => { onPlayers(e.target.value); setDone(false) }}
        className="mt-1 w-full rounded-2xl border border-line bg-panel-2 p-4 outline-none focus:border-mute"
      />
      <Row label="Antal lag" hint={`${names.length} spelare`}>
        <Stepper label="antal lag" value={count} min={2} max={MAX_TEAMS} onChange={(n) => { setCount(n); setDone(false) }} />
      </Row>
      {names.length < count && <p className="text-sm text-mute">Skriv minst {count} namn för att lotta.</p>}
      {done && (
        <ul className="mt-2 space-y-2">
          {teams.map((t) => (
            <li key={t.id} className="rounded-2xl bg-panel-2 px-4 py-2">
              <b style={{ color: TEAM_COLORS[t.color] }}>{t.name}</b>
              <div className="text-sm">{t.members.join(', ')}</div>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
