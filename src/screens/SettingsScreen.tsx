import { useRef } from 'preact/hooks'
import { Upload, Download, Trash2, Smartphone, Share2, Info } from 'lucide-preact'
import { useDB, updateSettings, exportData, importData, resetAll } from '../store'
import { pop } from '../nav'
import { Back, Seg, Switch, MiniStep, confirm, toast } from '../components/ui'
import { showW, unit, round1 } from '../lib/units'
import { isStandalone } from '../lib/device'
import { plural } from '../lib/util'

const LB = 2.20462
async function saveBackup() {
  const text = exportData()
  const d = new Date()
  const name = `iron-log-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`
  const file = new File([text], name, { type: 'application/json' })
  // On iPhone the share sheet lets you save to Files or send it anywhere.
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Iron Log backup' }); return } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  toast('Backup saved', name)
}

export function SettingsScreen() {
  const s = useDB((d) => d.settings)
  const counts = useDB((d) => `${d.sessions.length}|${d.plans.length}|${d.weighs.length}`)
  const [nSessions, nPlans] = counts.split('|').map(Number)
  const file = useRef<HTMLInputElement>(null)
  const wStep = s.unit === 'lb' ? 1 / LB : 0.5
  const loadBackup = async (f: File) => {
    try {
      const text = await f.text()
      const ok = await confirm({ title: 'Load this backup?', text: 'Everything in the app now is replaced by the backup.', ok: 'Load backup', danger: true })
      if (!ok) return
      importData(text); toast('Backup loaded')
    } catch (e) { toast('Could not load it', (e as Error).message || 'This file is not an Iron Log backup.', 'info') }
  }
  return (
    <>
      <div class="topbar"><Back onClick={pop} /></div>
      <div class="big-title">Settings</div>

      {!isStandalone() && (
        <div class="card" style={{ borderColor: 'rgba(255,90,54,.4)', marginBottom: 14 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <Smartphone style={{ width: 26, height: 26, color: 'var(--accent2)', flex: 'none' }} />
            <div style={{ fontSize: 17, fontWeight: 700 }}>Put Iron Log on your home screen</div>
          </div>
          <ol class="steps">
            <li>Open this page in Safari.</li>
            <li>Tap the Share button <Share2 style={{ width: 16, height: 16, verticalAlign: '-2px' }} /> at the bottom.</li>
            <li>Tap Add to Home Screen, then Add.</li>
          </ol>
        </div>
      )}

      <div class="section-head" style={{ marginTop: 6 }}><div class="section-title">Units</div></div>
      <Seg value={s.unit} options={[{ id: 'kg', name: 'Kilograms' }, { id: 'lb', name: 'Pounds' }]} onChange={(v) => updateSettings({ unit: v })} />

      <div class="section">
        <div class="section-head"><div class="section-title">Body weight goal</div></div>
        <div class="card stack">
          <MiniStep label="Start weight" value={`${showW(s.startKg)} ${unit()}`} onDec={() => updateSettings({ startKg: round1(Math.max(20, s.startKg - wStep)) })} onInc={() => updateSettings({ startKg: round1(s.startKg + wStep) })} />
          <MiniStep label="Goal weight" value={`${showW(s.goalKg)} ${unit()}`} onDec={() => updateSettings({ goalKg: round1(Math.max(20, s.goalKg - wStep)) })} onInc={() => updateSettings({ goalKg: round1(s.goalKg + wStep) })} />
        </div>
      </div>

      <div class="section">
        <div class="section-head"><div class="section-title">Workout</div></div>
        <div class="list">
          <div class="row"><div class="grow"><div class="t">Keep screen on</div><div class="s">While a workout is open</div></div><Switch on={s.keepAwake} onChange={(v) => updateSettings({ keepAwake: v })} /></div>
          <div class="row"><div class="grow"><div class="t">Sounds</div><div class="s">Rest over, records and timers</div></div><Switch on={s.sound} onChange={(v) => updateSettings({ sound: v })} /></div>
        </div>
        <div class="muted" style={{ fontSize: 14, margin: '10px 4px 0', lineHeight: 1.4 }}>Keep the app open during rest. iPhone does not let home screen apps ring while closed.</div>
      </div>

      <div class="section">
        <div class="section-head"><div class="section-title">Backup</div></div>
        <div class="card">
          <div class="sub" style={{ fontSize: 15, lineHeight: 1.45 }}>
            Everything is saved on this phone only: {plural(nSessions, 'workout')} and {plural(nPlans, 'plan')}. Save a backup now and then, so a new phone can load it.
          </div>
          <div class="btn-row" style={{ marginTop: 14 }}>
            <button class="btn secondary small" onClick={saveBackup}><Upload />Save backup</button>
            <button class="btn secondary small" onClick={() => file.current?.click()}><Download />Load backup</button>
          </div>
          <input ref={file} type="file" accept="application/json,.json" style={{ display: 'none' }}
            onChange={(e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) loadBackup(f); (e.target as HTMLInputElement).value = '' }} />
        </div>
      </div>

      <div class="section">
        <div class="section-head"><div class="section-title">About</div></div>
        <div class="card">
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <Info style={{ width: 20, height: 20, color: 'var(--muted)', flex: 'none', marginTop: 2 }} />
            <div class="sub" style={{ fontSize: 14.5, lineHeight: 1.45 }}>
              Iron Log works offline. The muscle models are made from BodyParts3D, by the Database Center for Life Science, shared under the CC BY-SA 2.1 Japan license.
            </div>
          </div>
        </div>
      </div>

      <div class="spacer-v" />
      <button class="btn danger" onClick={async () => {
        if (await confirm({ title: 'Erase everything?', text: 'All workouts, plans, weigh-ins and your own exercises are deleted. The starter plans come back. You cannot undo this.', ok: 'Erase everything', danger: true })) { resetAll(); pop(); toast('App reset') }
      }}><Trash2 />Erase everything</button>
    </>
  )
}
