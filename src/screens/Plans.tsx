import { useRef, useState } from 'preact/hooks'
import { Plus, Play, ChevronRight, GripVertical, ArrowUpDown, Ellipsis, Share2, Copy, Trash2, ClipboardPaste, Download, Check, ListChecks } from 'lucide-preact'
import { useDB, savePlan, deletePlan, copyPlan, movePlan, getDB, saveExercise, exById } from '../store'
import { push, pop } from '../nav'
import { BodyPair, Thumb } from '../components/Body'
import { Back, Switch, MiniStep, SheetFrame, openSheet, closeSheet, confirm, toast, useSortable } from '../components/ui'
import { planMinutes } from '../lib/stats'
import { planToCode, codeToPlan } from '../lib/share'
import { fmtW, showW, stepW, unit } from '../lib/units'
import { fmtClock, plural, WEEKDAYS, WEEKDAYS_LONG, uid } from '../lib/util'
import { planMuscles, startPlan } from './Today'
import { openExercisePicker } from './Library'
import type { Plan, PlanItem } from '../types'

const ORDER = [1, 2, 3, 4, 5, 6, 0]
export function daysText(p: Plan) {
  if (p.daily) return 'Every day'
  if (!p.days.length) return 'No days set'
  const d = ORDER.filter((x) => p.days.includes(x)).map((x) => WEEKDAYS[x])
  return d.length > 1 ? d.slice(0, -1).join(', ') + ' and ' + d[d.length - 1] : 'Every ' + WEEKDAYS_LONG[p.days[0]]
}
export function itemText(it: PlanItem) {
  const ex = exById(it.exId); const t = ex?.tracking ?? 'weightReps'
  const reps = it.repMin && it.repMin !== it.repMax ? `${it.repMin} to ${it.repMax}` : `${it.repMax}`
  const side = ex?.perSide ? ' each side' : ''
  const main = t === 'time' ? `${it.sets} × ${fmtClock(it.seconds)}${side}` : t === 'weightDistance' ? `${it.sets} × ${it.meters} m` : `${it.sets} × ${reps} reps${side}`
  const w = (t === 'weightReps' || t === 'weightDistance') && it.kg > 0 ? ` · ${fmtW(it.kg)}` : ''
  return main + w
}

/* ---------- plans tab ---------- */
export function Plans() {
  const plans = useDB((d) => d.plans)
  const exercises = useDB((d) => d.exercises)
  const exMap = new Map(exercises.map((e) => [e.id, e]))
  const [reorder, setReorder] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useSortable(ref, movePlan, reorder)
  const newPlan = () => {
    const p: Plan = { id: uid(), name: 'New plan', focus: '', days: [], daily: false, items: [] }
    savePlan(p); push({ name: 'plan', id: p.id })
  }
  return (
    <>
      <div class="topbar">
        <div class="label">{plural(plans.length, 'plan')}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button class="pill-btn" onClick={openImport}><Download />Import</button>
          <button class="pill-btn accent" onClick={newPlan}><Plus />New</button>
        </div>
      </div>
      <div class="big-title">Plans</div>
      {plans.length > 1 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: -6, marginBottom: 10 }}>
          <button class="section-link" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={() => setReorder(!reorder)}>
            {reorder ? <><Check style={{ width: 18, height: 18 }} />Done</> : <><ArrowUpDown style={{ width: 18, height: 18 }} />Reorder</>}
          </button>
        </div>
      )}
      {plans.length === 0 && (
        <div class="card empty"><ListChecks /><div>No plans yet. Make one, or import a plan code from a friend.</div></div>
      )}
      <div ref={ref} class="list">
        {plans.map((p) => {
          const m = planMuscles(p, exMap)
          return (
            <div key={p.id} class="row tap" onClick={() => !reorder && push({ name: 'plan', id: p.id })}>
              <Thumb primary={m.primary} secondary={m.secondary} pair />
              <div class="grow">
                <div class="t ellipsis">{p.name}</div>
                <div class="s">{daysText(p)}</div>
                <div class="s" style={{ marginTop: 1, color: 'var(--muted)' }}>{plural(p.items.length, 'exercise')} · about {planMinutes(p.items)} min</div>
              </div>
              {reorder
                ? <div class="handle" aria-label="Drag to move" onClick={(e) => e.stopPropagation()}><GripVertical /></div>
                : <button class="icon-btn accent" aria-label={`Start ${p.name}`} onClick={(e) => { e.stopPropagation(); startPlan(p.id) }}><Play /></button>}
            </div>
          )
        })}
      </div>
      {plans.length > 0 && <div class="muted center" style={{ fontSize: 14, marginTop: 14 }}>Tap a plan to edit it or share it with a friend.</div>}
    </>
  )
}

/* ---------- one plan ---------- */
export function PlanEditor({ id }: { id: string }) {
  const p = useDB((d) => d.plans.find((x) => x.id === id))
  const exercises = useDB((d) => d.exercises)
  const ref = useRef<HTMLDivElement>(null)
  const [reorder, setReorder] = useState(false)
  useSortable(ref, (a, b) => {
    const cur = getDB().plans.find((x) => x.id === id); if (!cur) return
    const items = [...cur.items]; const [x] = items.splice(a, 1); items.splice(b, 0, x); savePlan({ ...cur, items })
  }, reorder)
  if (!p) return <><div class="topbar"><Back onClick={pop} /></div><div class="card empty">This plan was deleted.</div></>
  const exMap = new Map(exercises.map((e) => [e.id, e]))
  const m = planMuscles(p, exMap)
  const up = (patch: Partial<Plan>) => savePlan({ ...p, ...patch })
  const flipDay = (d: number) => up({ days: p.days.includes(d) ? p.days.filter((x) => x !== d) : [...p.days, d] })

  return (
    <>
      <div class="topbar">
        <Back label="Plans" onClick={pop} />
        <div class="spacer" />
        <button class="icon-btn" aria-label="Share plan" onClick={() => openShare(p)}><Share2 /></button>
        <button class="icon-btn" aria-label="Plan options" onClick={() => openPlanMenu(p)}><Ellipsis /></button>
      </div>
      <div class="hero-fig"><BodyPair primary={m.primary} secondary={m.secondary} /></div>

      <input class="title-input" value={p.name} maxLength={40} aria-label="Plan name" placeholder="Plan name"
        onInput={(e) => up({ name: (e.target as HTMLInputElement).value })} onBlur={(e) => { if (!(e.target as HTMLInputElement).value.trim()) up({ name: 'My plan' }) }} />
      <input class="focus-input" value={p.focus} maxLength={60} aria-label="What this plan trains" placeholder="What it trains, for example Chest and arms"
        onInput={(e) => up({ focus: (e.target as HTMLInputElement).value })} />
      <div class="muted" style={{ fontSize: 15, fontWeight: 600, margin: '4px 2px 0' }}>{plural(p.items.length, 'exercise')} · about {planMinutes(p.items)} min</div>

      <div class="section" style={{ marginTop: 20 }}>
        <div class="section-head"><div class="section-title">Days</div></div>
        <div class="card">
          <div class="day-pick" style={p.daily ? { opacity: 0.4, pointerEvents: 'none' } : undefined}>
            {ORDER.map((d) => <button key={d} class={p.days.includes(d) || p.daily ? 'on' : ''} onClick={() => flipDay(d)}>{WEEKDAYS[d]}</button>)}
          </div>
          <div class="row" style={{ padding: '14px 0 0', minHeight: 0 }}>
            <div class="grow"><div class="t">Every day</div><div class="s">For small routines like daily core</div></div>
            <Switch on={p.daily} onChange={(v) => up(v || p.days.length < 7 ? { daily: v } : { daily: v, days: [] })} />
          </div>
        </div>
      </div>

      <div class="section">
        <div class="section-head">
          <div class="section-title">Exercises</div>
          {p.items.length > 1 && <button class="section-link" onClick={() => setReorder(!reorder)}>{reorder ? 'Done' : 'Reorder'}</button>}
        </div>
        {p.items.length === 0 && <div class="card empty"><ListChecks /><div>Add the exercises for this plan.</div></div>}
        <div ref={ref} class="list" style={p.items.length ? undefined : { display: 'none' }}>
          {p.items.map((it, i) => {
            const ex = exMap.get(it.exId)
            return (
              <div key={it.id} class="row tap" onClick={() => !reorder && openItemEditor(p.id, it.id)}>
                <div class="num" style={{ width: 22, color: 'var(--muted)', fontWeight: 700, fontSize: 15, flex: 'none' }}>{i + 1}</div>
                {ex ? <Thumb primary={ex.primary} secondary={ex.secondary} /> : <div class="thumb" />}
                <div class="grow">
                  <div class="t">{ex?.name ?? 'Deleted exercise'}</div>
                  <div class="s num">{itemText(it)}</div>
                  <div class="s" style={{ color: 'var(--muted)', marginTop: 1 }}>Rest {fmtClock(it.rest)}{it.note ? ` · ${it.note}` : ''}</div>
                </div>
                {reorder ? <div class="handle" aria-label="Drag to move" onClick={(e) => e.stopPropagation()}><GripVertical /></div> : <ChevronRight class="chev" />}
              </div>
            )
          })}
        </div>
        <button class="btn tinted" style={{ marginTop: 12 }} onClick={() => openExercisePicker(`Add to ${p.name}`, (ids) => {
          const cur = getDB().plans.find((x) => x.id === p.id); if (!cur) return
          const add = ids.map((exId): PlanItem => {
            const t = exById(exId)?.tracking
            return { id: uid(), exId, sets: 3, repMin: 8, repMax: 12, kg: 0, rest: 90, seconds: t === 'time' ? 30 : 0, meters: t === 'weightDistance' ? 40 : 0, note: '' }
          })
          savePlan({ ...cur, items: [...cur.items, ...add] })
        })}><Plus />Add exercises</button>
      </div>

      <div class="spacer-v" />
      <button class="btn primary" disabled={!p.items.length} onClick={() => startPlan(p.id)}><Play />Start this workout</button>
    </>
  )
}

function openItemEditor(planId: string, itemId: string) {
  const id = openSheet(() => <ItemEditor />)
  function ItemEditor() {
    const p = useDB((d) => d.plans.find((x) => x.id === planId))
    const it = p?.items.find((x) => x.id === itemId)
    if (!p || !it) { setTimeout(() => closeSheet(id)); return <div /> }
    const ex = exById(it.exId); const t = ex?.tracking ?? 'weightReps'
    const up = (patch: Partial<PlanItem>) => {
      const n = { ...it, ...patch }
      if (n.repMin > n.repMax) { if (patch.repMin !== undefined) n.repMax = n.repMin; else n.repMin = n.repMax }
      savePlan({ ...p, items: p.items.map((x) => (x.id === it.id ? n : x)) })
    }
    return (
      <SheetFrame title={ex?.name ?? 'Exercise'}>
        <div class="card stack">
          <MiniStep label="Sets" value={String(it.sets)} onDec={() => up({ sets: Math.max(1, it.sets - 1) })} onInc={() => up({ sets: Math.min(12, it.sets + 1) })} />
          {(t === 'weightReps' || t === 'reps') && <>
            <MiniStep label="Fewest reps" value={String(it.repMin)} onDec={() => up({ repMin: Math.max(1, it.repMin - 1) })} onInc={() => up({ repMin: Math.min(100, it.repMin + 1) })} />
            <MiniStep label="Most reps" value={String(it.repMax)} onDec={() => up({ repMax: Math.max(1, it.repMax - 1) })} onInc={() => up({ repMax: Math.min(100, it.repMax + 1) })} />
          </>}
          {(t === 'weightReps' || t === 'weightDistance') &&
            <MiniStep label="Start weight" value={`${showW(it.kg)} ${unit()}`} onDec={() => up({ kg: stepW(it.kg, -1) })} onInc={() => up({ kg: stepW(it.kg, 1) })} />}
          {t === 'time' && <MiniStep label="Hold" value={fmtClock(it.seconds)} onDec={() => up({ seconds: Math.max(5, it.seconds - 5) })} onInc={() => up({ seconds: Math.min(600, it.seconds + 5) })} />}
          {t === 'weightDistance' && <MiniStep label="Distance" value={`${it.meters} m`} onDec={() => up({ meters: Math.max(5, it.meters - 5) })} onInc={() => up({ meters: Math.min(500, it.meters + 5) })} />}
          <MiniStep label="Rest" value={fmtClock(it.rest)} onDec={() => up({ rest: Math.max(0, it.rest - 15) })} onInc={() => up({ rest: Math.min(600, it.rest + 15) })} />
        </div>
        <label class="field" style={{ marginTop: 14 }}><span>Note</span>
          <input class="input" value={it.note} maxLength={80} placeholder="For example Seat on 4" onInput={(e) => up({ note: (e.target as HTMLInputElement).value })} />
        </label>
        <div class="muted" style={{ fontSize: 14, margin: '-4px 4px 14px' }}>Once you train it, the app starts from what you did last time.</div>
        <div class="dialog-actions" style={{ marginTop: 0 }}>
          <button class="btn primary" onClick={() => closeSheet(id)}><Check />Done</button>
          <button class="btn danger" onClick={() => { closeSheet(id); savePlan({ ...p, items: p.items.filter((x) => x.id !== it.id) }) }}><Trash2 />Remove from plan</button>
        </div>
      </SheetFrame>
    )
  }
}

function openPlanMenu(p: Plan) {
  const id = openSheet(() => (
    <SheetFrame title={p.name}>
      <div class="dialog-actions" style={{ marginTop: 4 }}>
        <button class="btn secondary" onClick={() => { closeSheet(id); setTimeout(() => openShare(p), 240) }}><Share2 />Share plan code</button>
        <button class="btn secondary" onClick={() => { closeSheet(id); const c = copyPlan(p.id); if (c) { toast('Plan copied'); pop(); setTimeout(() => push({ name: 'plan', id: c }), 30) } }}><Copy />Make a copy</button>
        <button class="btn danger" onClick={async () => {
          closeSheet(id)
          if (await confirm({ title: `Delete ${p.name}?`, text: 'Past workouts stay in your history.', ok: 'Delete plan', danger: true })) { pop(); deletePlan(p.id) }
        }}><Trash2 />Delete plan</button>
      </div>
    </SheetFrame>
  ))
}

/* ---------- share codes ---------- */
async function copyText(t: string) {
  try { await navigator.clipboard.writeText(t); return true } catch { return false }
}
async function openShare(p: Plan) {
  const code = await planToCode(p, new Map(getDB().exercises.map((e) => [e.id, e])))
  const id = openSheet(() => (
    <SheetFrame title="Share plan">
      <p class="dialog-text">Send this code to a friend. They open Plans, tap Import and paste it.</p>
      <textarea class="input code-box num" readOnly value={code} onFocus={(e) => (e.target as HTMLTextAreaElement).select()} />
      <div class="dialog-actions">
        <button class="btn primary" onClick={async () => { if (await copyText(code)) { toast('Code copied', 'Paste it in a message to a friend'); closeSheet(id) } else toast('Could not copy', 'Press and hold the code to copy it', 'info') }}><Copy />Copy code</button>
        {'share' in navigator && <button class="btn secondary" onClick={() => navigator.share({ title: `${p.name} plan`, text: `My ${p.name} plan for Iron Log. Open Plans, tap Import and paste this code:\n\n${code}` }).catch(() => {})}><Share2 />Share</button>}
      </div>
    </SheetFrame>
  ))
}

export function openImport() {
  let text = ''
  const id = openSheet(() => <Import />)
  function Import() {
    const [v, setV] = useState(text)
    const [err, setErr] = useState('')
    const [busy, setBusy] = useState(false)
    const go = async () => {
      setBusy(true); setErr('')
      try {
        const exs = new Map(getDB().exercises.map((e) => [e.id, e]))
        const r = await codeToPlan(v, exs)
        r.newExercises.forEach(saveExercise)
        savePlan(r.plan)
        closeSheet(id)
        toast('Plan added', r.missing ? `${r.plan.name}. ${plural(r.missing, 'exercise')} could not be found.` : r.plan.name)
        push({ name: 'plan', id: r.plan.id })
      } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
    }
    return (
      <SheetFrame title="Import a plan">
        <p class="dialog-text">Paste a plan code a friend sent you. It starts with IRON1.</p>
        <textarea class="input code-box num" value={v} placeholder="IRON1-..." onInput={(e) => { text = (e.target as HTMLTextAreaElement).value; setV(text); setErr('') }} />
        {err && <div style={{ color: 'var(--red)', fontWeight: 600, fontSize: 15, margin: '10px 4px 0' }}>{err}</div>}
        <div class="dialog-actions">
          <button class="btn secondary" onClick={async () => { try { const t = await navigator.clipboard.readText(); text = t; setV(t); setErr('') } catch { setErr('Press and hold the box above, then tap Paste.') } }}><ClipboardPaste />Paste</button>
          <button class="btn primary" disabled={!v.trim() || busy} onClick={go}><Download />Add plan</button>
        </div>
      </SheetFrame>
    )
  }
}
