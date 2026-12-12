import { useState } from 'react'
import { Button, Row, Segmented, Sheet, Stepper, Toggle, cx } from '../components/ui'
import {
  ABILITY_LABEL,
  BUILTIN_ROLES,
  CITIZEN_ID,
  MAX_CUSTOM_ROLES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  TEAM_LABEL,
  allRoles,
  autoBuiltin,
  cleanRole,
  mixFor,
  newId,
  validateMix,
  type Ability,
  type Player,
  type RoleDef,
  type Settings,
  type Stats,
  type Team,
} from '../lib/game'

type Common = { open: boolean; onClose: () => void }

export function SettingsPanel({ open, onClose, settings, onSettings }: Common & { settings: Settings; onSettings: (s: Settings) => void }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onSettings({ ...settings, [k]: v })
  return (
    <Sheet open={open} onClose={onClose} title="Inställningar">
      <div className="divide-y divide-line">
        <Row label="Visa roll när någon dör" hint="Av = rollen hålls hemlig hela spelet.">
          <Toggle label="Visa roll när någon dör" on={settings.revealRoles} onChange={(v) => set('revealRoles', v)} />
        </Row>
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
        <li>Alla får en hemlig roll: <b className="text-signal">maffia</b>, doktor, polis eller medborgare.</li>
        <li>
          <b>Natt:</b> mobilen går runt till alla levande, en i taget. Maffian väljer ett offer, doktorn en att rädda och polisen en att undersöka. Alla andra pekar bara på någon så att ingen ser vem som har en roll.
        </li>
        <li><b>Morgon:</b> ni får veta vem som dog. Räddade doktorn rätt person dör ingen.</li>
        <li><b>Dag:</b> prata, anklaga, försvara er. Sedan röstar ni. Den med flest röster åker ut.</li>
        <li><b>Vinst:</b> staden vinner när hela maffian är borta. Maffian vinner när de är lika många som resten.</li>
      </ol>
      <p className="mt-4 text-sm text-mute">Mellan {MIN_PLAYERS} och {MAX_PLAYERS} spelare. Fler spelare ger fler maffiamedlemmar.</p>
      <p className="mt-2 text-sm text-mute">Döda spelare får inte säga något och inte visa hur de tycker.</p>
    </Sheet>
  )
}

export function StatsPanel({ open, onClose, stats, players, onReset }: Common & { stats: Stats; players: Player[]; onReset: () => void }) {
  const names = Array.from(new Set([...players.map((p) => p.name), ...Object.keys(stats)]))
  const rows = names.map((n) => ({ n, s: stats[n] })).filter((r) => r.s)
  rows.sort((a, b) => b.s.wins - a.s.wins)
  return (
    <Sheet open={open} onClose={onClose} title="Statistik" footer={rows.length ? <Button variant="danger" className="w-full" onClick={onReset}>Nollställ statistiken</Button> : undefined}>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-mute">Ingen statistik än. Spela ett spel så dyker den upp här.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-xs tracking-wider text-mute uppercase">
            <tr>
              <th className="py-2 text-left font-medium">Spelare</th>
              <th className="font-medium">Spel</th>
              <th className="font-medium">Som maffia</th>
              <th className="font-medium">Vinster</th>
            </tr>
          </thead>
          <tbody className="text-center tabular-nums">
            {rows.map(({ n, s }) => (
              <tr key={n} className="border-t border-line">
                <td className="py-2.5 text-left font-medium">{n}</td>
                <td>{s.games}</td>
                <td>{s.mafiaWins}/{s.asMafia}</td>
                <td className="font-display text-base font-bold">{s.wins}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Sheet>
  )
}

/** Roller: hur många av varje, och egna roller. */
export function RolesPanel({
  open,
  onClose,
  playerCount,
  settings,
  customRoles,
  counts,
  onSettings,
  onCounts,
  onCustomRoles,
}: Common & {
  playerCount: number
  settings: Settings
  customRoles: RoleDef[]
  counts: Record<string, number>
  onSettings: (s: Settings) => void
  onCounts: (c: Record<string, number>) => void
  onCustomRoles: (r: RoleDef[]) => void
}) {
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [team, setTeam] = useState<Team>('town')
  const [ability, setAbility] = useState<Ability>('none')

  const defs = allRoles(customRoles)
  const mix = mixFor(playerCount, settings, customRoles, counts)
  const problem = validateMix(playerCount, mix, defs)

  const setAuto = (auto: boolean) => {
    // När man går över till manuellt börjar man från det automatiska förslaget
    if (!auto) onCounts({ ...counts, ...autoBuiltin(playerCount) })
    onSettings({ ...settings, autoMix: auto })
  }
  const setCount = (id: string, n: number) => onCounts({ ...counts, [id]: n })

  const add = () => {
    const role = cleanRole({ id: newId(), name, text, team, ability })
    if (!role || customRoles.length >= MAX_CUSTOM_ROLES) return
    onCustomRoles([...customRoles, role])
    onCounts({ ...counts, [role.id]: 1 })
    setName('')
    setText('')
    setTeam('town')
    setAbility('none')
  }
  const remove = (id: string) => {
    onCustomRoles(customRoles.filter((r) => r.id !== id))
    const rest = { ...counts }
    delete rest[id]
    onCounts(rest)
  }

  const line = (d: RoleDef) => {
    const isCitizen = d.id === CITIZEN_ID
    const fixed = isCitizen || (settings.autoMix && d.builtin)
    return (
      <li key={d.id} className="flex items-center gap-3 py-3" data-role-row={d.id}>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium">{d.name}</span>
            <span className={cx('rounded-full px-2 py-0.5 text-[11px]', d.team === 'mafia' ? 'bg-signal/15 text-signal' : 'bg-panel-2 text-mute')}>{TEAM_LABEL[d.team]}</span>
          </div>
          <div className="text-sm text-mute">{d.ability === 'none' ? d.text : ABILITY_LABEL[d.ability]}</div>
        </div>
        {fixed ? (
          <span className="w-10 text-center font-display text-xl font-bold tabular-nums" aria-label={`Antal ${d.name}`}>
            {mix[d.id] ?? 0}
          </span>
        ) : (
          <Stepper label={`antal ${d.name}`} value={mix[d.id] ?? 0} min={0} max={playerCount} onChange={(n) => setCount(d.id, n)} />
        )}
        {!d.builtin && (
          <button onClick={() => remove(d.id)} aria-label={`Ta bort rollen ${d.name}`} className="grid size-9 place-items-center rounded-full text-mute hover:bg-panel-2 hover:text-signal">
            ✕
          </button>
        )}
      </li>
    )
  }

  return (
    <Sheet open={open} onClose={onClose} title="Roller" footer={<Button variant="primary" className="w-full" onClick={onClose}>Klar</Button>}>
      <p className="text-sm text-mute">{playerCount} spelare. Medborgare fyller ut resten.</p>
      <Row label="Automatisk fördelning" hint="Maffia, doktor och polis efter antal spelare. Egna roller räknar du själv.">
        <Toggle label="Automatisk fördelning" on={settings.autoMix} onChange={setAuto} />
      </Row>
      <ul className="divide-y divide-line border-t border-line">{[...BUILTIN_ROLES.slice(0, 3), ...customRoles, BUILTIN_ROLES[3]].map(line)}</ul>
      {problem && (
        <p role="alert" className="mt-3 rounded-2xl bg-signal/10 px-4 py-3 text-sm text-signal">
          {problem}
        </p>
      )}

      <h3 className="mt-6 mb-2 text-xs font-semibold tracking-[0.14em] text-mute uppercase">Ny egen roll</h3>
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="Namn, till exempel Bodyguard" aria-label="Namn på ny roll" className="h-12 w-full rounded-2xl border border-line bg-panel-2 px-4 outline-none placeholder:text-mute/60 focus:border-mute" />
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={140} placeholder="Vad gör rollen? (visas för spelaren)" aria-label="Beskrivning av ny roll" className="mt-2 h-12 w-full rounded-2xl border border-line bg-panel-2 px-4 outline-none placeholder:text-mute/60 focus:border-mute" />
      <div className="mt-2">
        <Segmented
          label="Lag"
          value={team}
          onChange={setTeam}
          options={[
            { value: 'town', label: 'Staden' },
            { value: 'mafia', label: 'Maffian' },
          ]}
        />
      </div>
      <select value={ability} onChange={(e) => setAbility(e.target.value as Ability)} aria-label="Förmåga på natten" className="mt-2 h-12 w-full rounded-2xl border border-line bg-panel-2 px-3 outline-none">
        {(Object.keys(ABILITY_LABEL) as Ability[]).map((a) => (
          <option key={a} value={a}>
            {ABILITY_LABEL[a]}
          </option>
        ))}
      </select>
      <Button className="mt-3 w-full" disabled={!name.trim() || customRoles.length >= MAX_CUSTOM_ROLES} onClick={add}>
        Lägg till roll
      </Button>
      <p className="mt-2 text-xs text-mute">Egna roller sparas på ditt konto och finns kvar nästa gång.</p>
    </Sheet>
  )
}
