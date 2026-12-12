import { Button, Row, Segmented, Sheet, Toggle } from '../components/ui'
import { MAX_PLAYERS, MIN_PLAYERS, type Player, type Settings, type Stats } from '../lib/game'

type Common = { open: boolean; onClose: () => void }

export function SettingsPanel({ open, onClose, settings, onSettings }: Common & { settings: Settings; onSettings: (s: Settings) => void }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onSettings({ ...settings, [k]: v })
  return (
    <Sheet open={open} onClose={onClose} title="Inställningar">
      <div className="divide-y divide-line">
        <Row label="Doktor" hint="Räddar en person per natt.">
          <Toggle label="Doktor" on={settings.doctor} onChange={(v) => set('doctor', v)} />
        </Row>
        <Row label="Polis" hint="Undersöker en person per natt.">
          <Toggle label="Polis" on={settings.police} onChange={(v) => set('police', v)} />
        </Row>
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
