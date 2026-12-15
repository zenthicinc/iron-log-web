import { useState } from 'preact/hooks'
import { Search, Plus, Star, ChevronRight, Pencil, Check, Trash2, ListChecks, Dumbbell, Trophy, Repeat, Target } from 'lucide-preact'
import { useDB, toggleStar, saveExercise, deleteExercise, newExerciseId, savePlan, getDB, exById } from '../store'
import { push, pop } from '../nav'
import { BodyPair, Thumb } from '../components/Body'
import { Back, SheetFrame, openSheet, closeSheet, confirm, toast, Switch } from '../components/ui'
import { MUSCLES, REGIONS, EQUIPMENT, TRACKING, muscleName, muscleRegion, equipmentName, type Region } from '../data/muscles'
import { bestsFor } from '../lib/stats'
import { fmtW } from '../lib/units'
import { fmtClock, uid } from '../lib/util'
import { ExerciseProgress } from './Progress'
import type { Exercise, Muscle, Tracking, Equipment } from '../types'

type Filter = 'all' | 'starred' | 'mine' | Region
const FILTERS: { id: Filter; name: string }[] = [
  { id: 'all', name: 'All' }, { id: 'starred', name: 'Starred' }, ...REGIONS, { id: 'mine', name: 'My own' },
]
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '')

export function filterExercises(list: Exercise[], q: string, f: Filter) {
  const words = norm(q).split(' ').filter(Boolean)
  return list.filter((e) => {
    if (f === 'starred' && !e.starred) return false
    if (f === 'mine' && !e.custom) return false
    if (f !== 'all' && f !== 'starred' && f !== 'mine' && !e.primary.some((m) => muscleRegion(m) === f)) return false
    if (!words.length) return true
    const hay = norm(`${e.name} ${e.primary.map(muscleName).join(' ')} ${equipmentName(e.equipment)}`)
    return words.every((w) => hay.includes(w))
  }).sort((a, b) => Number(!!b.starred) - Number(!!a.starred) || a.name.localeCompare(b.name))
}
export const exSub = (e: Exercise) => `${e.primary.map(muscleName).join(', ') || 'No muscles set'} · ${equipmentName(e.equipment)}`

function SearchBox({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  return (
    <div class="search">
      <Search />
      <input class="input" type="search" placeholder="Search exercises or muscles" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
    </div>
  )
}
function FilterChips({ f, setF }: { f: Filter; setF: (v: Filter) => void }) {
  return (
    <div class="chips" style={{ marginTop: 12 }}>
      {FILTERS.map((x) => <button key={x.id} class={'chip' + (f === x.id ? ' on' : '')} onClick={() => setF(x.id)}>{x.id === 'starred' && <Star />}{x.name}</button>)}
    </div>
  )
}

/* ---------- library tab ---------- */
export function Library() {
  const exercises = useDB((d) => d.exercises)
  const [q, setQ] = useState('')
  const [f, setF] = useState<Filter>('all')
  const list = filterExercises(exercises, q, f)
  return (
    <>
      <div class="topbar">
        <div class="label">{exercises.length} exercises</div>
        <button class="pill-btn accent" onClick={() => openExerciseEditor()}><Plus />New</button>
      </div>
      <div class="big-title">Exercises</div>
      <SearchBox q={q} setQ={setQ} />
      <FilterChips f={f} setF={setF} />
      <div class="spacer-v" />
      {list.length === 0 ? (
        <div class="card empty"><Search /><div>No exercises match.</div>
          <button class="btn tinted small inline" style={{ margin: '14px auto 0' }} onClick={() => openExerciseEditor(undefined, q)}><Plus />Make "{q || 'new exercise'}"</button>
        </div>
      ) : (
        <div class="list">
          {list.map((e) => (
            <button key={e.id} class="row tap" onClick={() => push({ name: 'exercise', id: e.id })}>
              <Thumb primary={e.primary} secondary={e.secondary} />
              <div class="grow">
                <div class="t">{e.name}</div>
                <div class="s ellipsis">{exSub(e)}</div>
              </div>
              {e.starred && <Star style={{ width: 18, height: 18, color: 'var(--gold)', fill: 'var(--gold)', flex: 'none' }} />}
              <ChevronRight class="chev" />
            </button>
          ))}
        </div>
      )}
    </>
  )
}

/* ---------- one exercise ---------- */
export function ExerciseDetail({ id }: { id: string }) {
  const e = useDB((d) => d.exercises.find((x) => x.id === id))
  const sessions = useDB((d) => d.sessions)
  if (!e) return <><div class="topbar"><Back onClick={pop} /></div><div class="card empty">This exercise was deleted.</div></>
  const b = bestsFor(e.id, sessions)
  const times = sessions.filter((s) => s.exercises.some((x) => x.exId === e.id && x.sets.some((y) => y.done))).length
  const cues = e.cues.split(/(?<=[.!?])\s+/).map((c) => c.trim()).filter(Boolean)
  return (
    <>
      <div class="topbar">
        <Back onClick={pop} />
        <div class="spacer" />
        <button class="icon-btn" aria-label={e.starred ? 'Unstar' : 'Star'} onClick={() => toggleStar(e.id)}>
          <Star style={e.starred ? { color: 'var(--gold)', fill: 'var(--gold)' } : undefined} />
        </button>
        <button class="icon-btn" aria-label="Edit exercise" onClick={() => openExerciseEditor(e)}><Pencil /></button>
      </div>
      <div class="hero-fig"><BodyPair primary={e.primary} secondary={e.secondary} size="lg" /></div>
      <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-.01em', lineHeight: 1.15, marginTop: 6 }}>{e.name}</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
        <span class="badge">{equipmentName(e.equipment)}</span>
        <span class="badge">{TRACKING.find((t) => t.id === e.tracking)?.name}</span>
        {e.perSide && <span class="badge">One side at a time</span>}
        {e.custom && <span class="badge green">My own</span>}
      </div>

      <div class="section">
        <div class="section-head"><div class="section-title">Muscles</div></div>
        <div class="card">
          <div class="label">Main</div>
          <div class="chips wrap" style={{ marginTop: 8 }}>{e.primary.map((m) => <span key={m} class="chip on">{muscleName(m)}</span>)}</div>
          {e.secondary.length > 0 && <>
            <div class="label" style={{ marginTop: 16 }}>Helpers</div>
            <div class="chips wrap" style={{ marginTop: 8 }}>{e.secondary.map((m) => <span key={m} class="chip sec on">{muscleName(m)}</span>)}</div>
          </>}
        </div>
      </div>

      {cues.length > 0 && (
        <div class="section">
          <div class="section-head"><div class="section-title">How to do it</div></div>
          <div class="card">
            {cues.map((c, i) => (
              <div key={i} class="cue"><span class="cue-n num">{i + 1}</span><span>{c}</span></div>
            ))}
          </div>
        </div>
      )}

      <div class="section">
        <div class="section-head"><div class="section-title">Your stats</div></div>
        <div class="stat-grid">
          <div class="stat"><Repeat class="ic" /><div class="v">{times}</div><div class="k">Workouts</div></div>
          {e.tracking === 'weightReps' || e.tracking === 'weightDistance'
            ? <div class="stat"><Dumbbell class="ic" /><div class="v">{b.kg ? fmtW(b.kg) : '0'}</div><div class="k">Heaviest</div></div>
            : e.tracking === 'time'
              ? <div class="stat"><Target class="ic" /><div class="v">{fmtClock(b.seconds)}</div><div class="k">Longest</div></div>
              : <div class="stat"><Target class="ic" /><div class="v">{b.reps}</div><div class="k">Most reps</div></div>}
          {e.tracking === 'weightReps' && <div class="stat" style={{ gridColumn: 'span 2' }}><Trophy class="ic" /><div class="v">{b.e1rm ? fmtW(Math.round(b.e1rm * 2) / 2) : 'Not yet'}</div><div class="k">Best estimated max for one rep</div></div>}
        </div>
        {times > 0 && <div style={{ marginTop: 14 }}><ExerciseProgress exId={e.id} /></div>}
      </div>

      <div class="spacer-v" />
      <button class="btn tinted" onClick={() => openAddToPlan(e)}><ListChecks />Add to a plan</button>
    </>
  )
}

function openAddToPlan(e: Exercise) {
  const id = openSheet(() => {
    const plans = getDB().plans
    return (
      <SheetFrame title="Add to which plan?">
        <div class="list">
          {plans.map((p) => (
            <button key={p.id} class="row tap" onClick={() => {
              const timed = e.tracking === 'time', carry = e.tracking === 'weightDistance'
              savePlan({ ...p, items: [...p.items, { id: uid(), exId: e.id, sets: 3, repMin: 8, repMax: 12, kg: 0, rest: 90, seconds: timed ? 30 : 0, meters: carry ? 40 : 0, note: '' }] })
              closeSheet(id); toast('Added', `${e.name} is now in ${p.name}`)
            }}>
              <div class="grow"><div class="t">{p.name}</div><div class="s">{p.items.length} exercises</div></div>
              {p.items.some((i) => i.exId === e.id) ? <span class="badge">Already in</span> : <Plus class="chev" />}
            </button>
          ))}
        </div>
      </SheetFrame>
    )
  })
}

/* ---------- make or edit an exercise ---------- */
export function openExerciseEditor(start?: Exercise, name = '', onSaved?: (e: Exercise) => void) {
  let draft: Exercise = start ? { ...start, primary: [...start.primary], secondary: [...start.secondary] }
    : { id: newExerciseId(), name, equipment: 'machine', primary: [], secondary: [], cues: '', tracking: 'weightReps', perSide: false, custom: true }
  const id = openSheet(() => <Editor />, { full: true })
  function Editor() {
    const [d, setD] = useState(draft)
    const up = (p: Partial<Exercise>) => { draft = { ...d, ...p }; setD(draft) }
    const toggle = (list: 'primary' | 'secondary', m: Muscle) => {
      const other = list === 'primary' ? 'secondary' : 'primary'
      const has = d[list].includes(m)
      up({ [list]: has ? d[list].filter((x) => x !== m) : [...d[list], m], [other]: d[other].filter((x) => x !== m) } as Partial<Exercise>)
    }
    const ok = d.name.trim().length > 0 && d.primary.length > 0
    const save = () => {
      const clash = getDB().exercises.find((x) => x.id !== d.id && x.name.toLowerCase() === d.name.trim().toLowerCase())
      if (clash) { toast('Name taken', 'Another exercise already has this name.', 'info'); return }
      const e = { ...d, name: d.name.trim(), cues: d.cues.trim() }
      saveExercise(e); closeSheet(id); onSaved?.(e)
      toast(start ? 'Exercise saved' : 'Exercise added', e.name)
    }
    return (
      <SheetFrame title={start ? 'Edit exercise' : 'New exercise'}>
        <div class="hero-fig small"><BodyPair primary={d.primary} secondary={d.secondary} /></div>
        <label class="field"><span>Name</span>
          <input class="input" value={d.name} maxLength={50} placeholder="For example Cable fly" onInput={(e) => up({ name: (e.target as HTMLInputElement).value })} />
        </label>
        <div class="field"><span>Main muscles</span>
          <div class="chips wrap">{MUSCLES.map((m) => <button key={m.id} class={'chip' + (d.primary.includes(m.id) ? ' on' : '')} onClick={() => toggle('primary', m.id)}>{m.name}</button>)}</div>
        </div>
        <div class="field"><span>Helper muscles</span>
          <div class="chips wrap">{MUSCLES.map((m) => <button key={m.id} class={'chip sec' + (d.secondary.includes(m.id) ? ' on' : '')} onClick={() => toggle('secondary', m.id)}>{m.name}</button>)}</div>
        </div>
        <div class="field"><span>Equipment</span>
          <div class="chips wrap">{EQUIPMENT.map((x) => <button key={x.id} class={'chip' + (d.equipment === x.id ? ' on' : '')} onClick={() => up({ equipment: x.id as Equipment })}>{x.name}</button>)}</div>
        </div>
        <div class="field"><span>What you log</span>
          <div class="chips wrap">{TRACKING.map((x) => <button key={x.id} class={'chip' + (d.tracking === x.id ? ' on' : '')} onClick={() => up({ tracking: x.id as Tracking })}>{x.name}</button>)}</div>
        </div>
        <div class="card row" style={{ padding: '12px 16px', minHeight: 0, marginBottom: 14 }}>
          <div class="grow"><div class="t">One side at a time</div><div class="s">Like one-arm rows or lunges</div></div>
          <Switch on={d.perSide} onChange={(v) => up({ perSide: v })} />
        </div>
        <label class="field"><span>How to do it</span>
          <textarea class="input" value={d.cues} maxLength={600} placeholder="Short tips, one sentence each." onInput={(e) => up({ cues: (e.target as HTMLTextAreaElement).value })} />
        </label>
        {!ok && <div class="muted" style={{ fontSize: 14.5, margin: '0 4px 10px' }}>Add a name and at least one main muscle.</div>}
        <button class="btn primary" disabled={!ok} onClick={save}><Check />Save</button>
        {start && <>
          <div class="spacer-v" />
          <button class="btn danger" onClick={async () => {
            const used = getDB().plans.filter((p) => p.items.some((i) => i.exId === start.id)).length
            const sure = await confirm({ title: `Delete ${start.name}?`, text: used ? `It is also removed from ${used} plan${used > 1 ? 's' : ''}. Past workouts keep it.` : 'Past workouts keep it.', ok: 'Delete exercise', danger: true })
            if (!sure) return
            closeSheet(id); deleteExercise(start.id); pop()
          }}><Trash2 />Delete exercise</button>
        </>}
      </SheetFrame>
    )
  }
}

/* ---------- pick exercises ---------- */
export function openExercisePicker(title: string, onPick: (ids: string[]) => void) {
  let picked: string[] = []
  const id = openSheet(() => <Picker />, { full: true })
  function Picker() {
    const exercises = useDB((d) => d.exercises)
    const [q, setQ] = useState('')
    const [f, setF] = useState<Filter>('all')
    const [sel, setSel] = useState<string[]>(picked)
    const list = filterExercises(exercises, q, f)
    const flip = (x: string) => { picked = sel.includes(x) ? sel.filter((y) => y !== x) : [...sel, x]; setSel(picked) }
    return (
      <SheetFrame title={title}>
        <SearchBox q={q} setQ={setQ} />
        <FilterChips f={f} setF={setF} />
        <div class="spacer-v" />
        <div class="list" style={{ marginBottom: 90 }}>
          {list.map((e) => {
            const on = sel.includes(e.id)
            return (
              <button key={e.id} class={'row tap' + (on ? ' picked' : '')} onClick={() => flip(e.id)}>
                <Thumb primary={e.primary} secondary={e.secondary} />
                <div class="grow"><div class="t">{e.name}</div><div class="s ellipsis">{exSub(e)}</div></div>
                <div class={'tick' + (on ? ' on' : '')}>{on && <Check />}</div>
              </button>
            )
          })}
          <button class="row tap" onClick={() => openExerciseEditor(undefined, q, (e) => { picked = [...picked, e.id]; setSel(picked) })}>
            <div class="thumb" style={{ display: 'grid', placeItems: 'center', color: 'var(--accent)' }}><Plus /></div>
            <div class="grow"><div class="t">Make a new exercise</div><div class="s">If you cannot find it here</div></div>
          </button>
        </div>
        <div class="sheet-foot">
          <button class="btn primary" disabled={!sel.length} onClick={() => { closeSheet(id); onPick(sel) }}>
            <Plus />{sel.length ? `Add ${sel.length} exercise${sel.length > 1 ? 's' : ''}` : 'Pick exercises'}
          </button>
        </div>
      </SheetFrame>
    )
  }
}

export const exName = (id: string) => exById(id)?.name ?? 'Deleted exercise'
