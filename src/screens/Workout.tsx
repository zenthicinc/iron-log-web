import { useEffect, useRef, useState } from 'preact/hooks'
import { ChevronDown, Ellipsis, Check, Plus, SkipForward, Pencil, ArrowUpDown, Trash2, Trophy, GripVertical, Play, Square, Minus, RotateCcw, Maximize2, ListChecks } from 'lucide-preact'
import {
  useDB, getDB, completeSet, undoSet, updateSet, addSet, removeSet, nextSet, changeRest, skipRest, finishWorkout, discardWorkout,
  renameWorkout, addToWorkout, removeFromWorkout, moveInWorkout, setEntryRest, lastSetsFor, exById, updateSettings,
} from '../store'
import { Focus, RestOverlay, RestStrip } from './Focus'
import { openWorkout, showSummary } from '../nav'
import { Figure, bestView } from '../components/Body'
import { Stepper, MiniStep, SheetFrame, openSheet, closeSheet, confirm, toast, useSortable } from '../components/ui'
import { sound, buzz, keepAwake, unlockAudio } from '../lib/device'
import { fmtW, showW, fromShow, stepW, unit } from '../lib/units'
import { fmtClock, plural } from '../lib/util'
import { sessionRecords } from '../lib/stats'
import { openExercisePicker } from './Library'
import { setText, SessionBody, previousOf } from './Progress'
import type { Session, SessionExercise, SetEntry } from '../types'

import { repRange, useNow, markSetDone } from './workoutKit'

/** Lives in the app shell: ends the rest when time is up, even if the workout screen is closed. */
export function RestWatcher() {
  const rest = useDB((d) => d.rest)
  useEffect(() => {
    if (!rest) return
    let warned = false
    const i = setInterval(() => {
      const left = rest.endsAt - Date.now()
      if (left <= 3500 && left > 0 && !warned) { warned = true; sound('tick') }
      if (left <= 0) {
        clearInterval(i)
        if (getDB().rest?.endsAt === rest.endsAt) {
          skipRest(); sound('rest'); buzz(200)
          toast('Rest is over', rest.label ? `Next: ${rest.label}` : 'Time for your next set')
        }
      }
    }, 250)
    return () => clearInterval(i)
  }, [rest?.endsAt])
  return null
}

/** Keeps the screen on while a workout is open. */
export function WakeKeeper() {
  const active = useDB((d) => !!d.active)
  const want = useDB((d) => d.settings.keepAwake)
  useEffect(() => {
    const on = active && want
    keepAwake(on)
    const vis = () => { if (document.visibilityState === 'visible') keepAwake(on) }
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, [active, want])
  return null
}

/* ---------- the workout screen ---------- */
export function Workout({ closing }: { closing?: boolean }) {
  const s = useDB((d) => d.active)
  const rest = useDB((d) => d.rest)
  const [reorder, setReorder] = useState(false)
  const view = useDB((d) => d.settings.workoutView)
  const [peek, setPeek] = useState(false)
  useEffect(() => { if (!rest) setPeek(false) }, [!rest])
  if (!s) return null
  const focus = view === 'focus' && !reorder && s.exercises.length > 0
  const setView = (v: 'focus' | 'list') => updateSettings({ workoutView: v })
  const total = s.exercises.reduce((a, e) => a + e.sets.length, 0)
  const done = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)
  const nxt = nextSet(s)

  return (
    <div class={'workout' + (closing ? ' closing' : '')} onPointerDown={unlockAudio}>
      <div class="wk-top">
        <button class="icon-btn" aria-label="Hide workout" onClick={() => openWorkout(false)}><ChevronDown /></button>
        <button class="wk-title" onClick={() => openMenu(setReorder)}>
          <div class="ellipsis" style={{ fontSize: 17, fontWeight: 750 }}>{s.name}</div>
          <WkClock start={s.start} />
        </button>
        <button class="icon-btn" aria-label={focus ? 'Show all sets' : 'Gym mode'} onClick={() => setView(focus ? 'list' : 'focus')}>{focus ? <ListChecks /> : <Maximize2 />}</button>
        <button class="icon-btn" aria-label="Workout options" onClick={() => openMenu(setReorder)}><Ellipsis /></button>
        <button class="pill-btn accent" onClick={() => finish(s)}>Finish</button>
      </div>
      <div class="wk-progress"><div class="progress" style={{ height: 6 }}><i style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
        <div class="sub" style={{ fontSize: 13, fontWeight: 650, marginTop: 6 }}>{done} of {plural(total, 'set')} done</div>
      </div>

      {focus && rest && peek && <RestStrip rest={rest} onOpen={() => setPeek(false)} />}
      {focus ? <Focus s={s} nxt={nxt} onList={() => setView('list')} onFinish={() => finish(s)} /> : (
      <div class="wk-body">
        {rest && <RestPanel rest={rest} />}
        {nxt && !reorder && <CurrentSet s={s} entry={nxt.entry} index={nxt.index} set={nxt.set} resting={!!rest} />}
        {!nxt && s.exercises.length > 0 && !reorder && (
          <div class="card center" style={{ padding: '26px 20px', borderColor: 'rgba(61,220,132,.35)', background: 'linear-gradient(180deg,#152419,#1b1b20)' }}>
            <div class="icon-btn" style={{ margin: '0 auto 12px', width: 60, height: 60, borderRadius: 30, color: 'var(--green)', background: 'rgba(61,220,132,.14)', borderColor: 'rgba(61,220,132,.3)' }}><Check /></div>
            <div style={{ fontSize: 24, fontWeight: 800 }}>All sets done</div>
            <div class="sub" style={{ margin: '6px 0 18px', fontSize: 16 }}>Great work. Finish to save it and see your stats.</div>
            <button class="btn primary" onClick={() => finish(s)}><Trophy />Finish workout</button>
          </div>
        )}
        {s.exercises.length === 0 && (
          <div class="card empty">
            <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)', marginBottom: 6 }}>Empty workout</div>
            <div>Add the exercises you want to do.</div>
          </div>
        )}

        {reorder && (
          <div class="card row" style={{ marginBottom: 14, borderColor: 'rgba(255,90,54,.4)' }}>
            <ArrowUpDown style={{ color: 'var(--accent2)', width: 22, height: 22, flex: 'none' }} />
            <div class="grow"><div class="t">Drag to reorder</div><div class="s">Use the handle on the right.</div></div>
            <button class="pill-btn accent" onClick={() => setReorder(false)}>Done</button>
          </div>
        )}
        <ExerciseList s={s} reorder={reorder} nextId={nxt?.set.id} />
        {!reorder && <button class="btn tinted" style={{ marginTop: 14 }} onClick={() => openExercisePicker('Add to workout', (ids) => addToWorkout(ids))}><Plus />Add exercise</button>}
      </div>
      )}
      {focus && rest && !peek && <RestOverlay s={s} rest={rest} nxt={nxt} onPeek={() => setPeek(true)} onFinish={() => finish(s)} />}
    </div>
  )
}

/** The workout timer. Its own component, so only this text redraws each second. */
function WkClock({ start }: { start: number }) {
  const now = useNow(1000)
  return <div class="num sub" style={{ fontSize: 14, fontWeight: 650 }}>{fmtClock((now - start) / 1000)}</div>
}

function RestPanel({ rest }: { rest: { endsAt: number; total: number; label: string } }) {
  const now = useNow(250)
  const left = Math.max(0, (rest.endsAt - now) / 1000)
  const frac = Math.min(1, left / Math.max(1, rest.total))
  const R = 54, C = 2 * Math.PI * R
  return (
    <div class="card rest-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        <div style={{ position: 'relative', width: 124, height: 124, flex: 'none' }}>
          <svg viewBox="0 0 124 124" width="124" height="124" style={{ transform: 'rotate(-90deg)' }}>
            <circle cx="62" cy="62" r={R} fill="none" stroke="rgba(255,255,255,.1)" stroke-width="10" />
            <circle cx="62" cy="62" r={R} fill="none" stroke="url(#rg)" stroke-width="10" stroke-linecap="round"
              stroke-dasharray={C} stroke-dashoffset={C * (1 - frac)} style={{ transition: 'stroke-dashoffset .5s linear' }} />
            <defs><linearGradient id="rg"><stop offset="0" stop-color="#ff9a6b" /><stop offset="1" stop-color="#ff5a36" /></linearGradient></defs>
          </svg>
          <div class="num" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 32, fontWeight: 800 }}>{fmtClock(Math.ceil(left))}</div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div class="label" style={{ color: 'var(--accent2)' }}>Rest</div>
          <div style={{ fontSize: 17, fontWeight: 700, marginTop: 4 }}>Breathe and recover</div>
          {rest.label && <div class="sub" style={{ fontSize: 15, marginTop: 4, lineHeight: 1.3 }}>Next: {rest.label}</div>}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.3fr', gap: 8, marginTop: 16 }}>
        <button class="btn secondary small" aria-label="Take 15 seconds off" onClick={() => changeRest(-15)}><Minus />15 s</button>
        <button class="btn secondary small" aria-label="Add 15 seconds" onClick={() => changeRest(15)}><Plus />15 s</button>
        <button class="btn tinted small" onClick={skipRest}><SkipForward />Skip rest</button>
      </div>
    </div>
  )
}

function CurrentSet({ s, entry, index, set, resting }: { s: Session; entry: SessionExercise; index: number; set: SetEntry; resting: boolean }) {
  const ex = exById(entry.exId)
  const last = lastSetsFor(entry.exId, s.start)
  const prev = last[index] ?? last[last.length - 1]
  const view = ex ? bestView(ex.primary) : 'front'
  const side = entry.perSide ? ' each side' : ''
  const t = entry.tracking

  const done = () => { markSetDone(entry.id, set.id) }

  return (
    <div class={'card now-card' + (resting ? ' dim' : '')}>
      <div style={{ display: 'flex', gap: 14 }}>
        {ex && <div class="now-fig"><Figure view={view} primary={ex.primary} secondary={ex.secondary} /></div>}
        <div style={{ minWidth: 0, flex: 1 }}>
          <span class="badge solid">{resting ? 'Up next' : 'Now'}</span>
          <div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.15, marginTop: 8, letterSpacing: '-.01em' }}>{entry.name}</div>
          <div style={{ fontSize: 17, fontWeight: 700, marginTop: 6 }}>Set {index + 1} of {entry.sets.length}</div>
          <div class="sub" style={{ fontSize: 15, marginTop: 4 }}>
            {t === 'time' ? `Hold ${fmtClock(set.seconds)}${side}` : t === 'weightDistance' ? `Carry ${set.meters} m` : `Aim for ${repRange(entry)} reps${side}`}
          </div>
          {prev && <div class="muted" style={{ fontSize: 14.5, marginTop: 4, fontWeight: 600 }}>Last time: {setText(entry, prev)}</div>}
        </div>
      </div>
      {entry.note && <div class="note">{entry.note}</div>}

      {(t === 'weightReps' || t === 'weightDistance') && (
        <div class="step-grid">
          <Stepper value={showW(set.kg)} unit={unit()} onDec={() => updateSet(entry.id, set.id, { kg: stepW(set.kg, -1) })}
            onInc={() => updateSet(entry.id, set.id, { kg: stepW(set.kg, 1) })} onType={(v) => updateSet(entry.id, set.id, { kg: Math.max(0, fromShow(v)) })} />
          {t === 'weightReps'
            ? <Stepper value={set.reps} unit="reps" decimals={0} onDec={() => updateSet(entry.id, set.id, { reps: Math.max(0, set.reps - 1) })}
                onInc={() => updateSet(entry.id, set.id, { reps: set.reps + 1 })} onType={(v) => updateSet(entry.id, set.id, { reps: Math.round(Math.max(0, v)) })} />
            : <Stepper value={set.meters} unit="meters" decimals={0} onDec={() => updateSet(entry.id, set.id, { meters: Math.max(0, set.meters - 5) })}
                onInc={() => updateSet(entry.id, set.id, { meters: set.meters + 5 })} onType={(v) => updateSet(entry.id, set.id, { meters: Math.round(Math.max(0, v)) })} />}
        </div>
      )}
      {t === 'reps' && (
        <div class="step-grid one">
          <Stepper value={set.reps} unit="reps" decimals={0} onDec={() => updateSet(entry.id, set.id, { reps: Math.max(0, set.reps - 1) })}
            onInc={() => updateSet(entry.id, set.id, { reps: set.reps + 1 })} onType={(v) => updateSet(entry.id, set.id, { reps: Math.round(Math.max(0, v)) })} />
        </div>
      )}
      {t === 'time' ? <HoldTimer key={set.id} entry={entry} set={set} onDone={done} /> : (
        <button class="btn primary big-done" onClick={done}><Check />Set done</button>
      )}
    </div>
  )
}

/** A countdown for timed holds. Stop early to save the time you held. */
function HoldTimer({ entry, set, onDone }: { entry: SessionExercise; set: SetEntry; onDone: () => void }) {
  const [start, setStart] = useState<number | null>(null)
  const now = useNow(200)
  const target = set.seconds
  const held = start ? (now - start) / 1000 : 0
  const left = Math.max(0, target - held)
  const fired = useRef(false)
  useEffect(() => {
    if (start && left <= 0 && !fired.current) { fired.current = true; finish(target) }
    else if (start && left <= 3.2 && left > 3 && !fired.current) sound('tick')
  })
  const finish = (sec: number) => { updateSet(entry.id, set.id, { seconds: Math.round(sec) }); setStart(null); onDone() }
  if (!start) return (
    <>
      <div class="step-grid one">
        <Stepper value={set.seconds} unit="seconds" decimals={0} onDec={() => updateSet(entry.id, set.id, { seconds: Math.max(5, set.seconds - 5) })}
          onInc={() => updateSet(entry.id, set.id, { seconds: set.seconds + 5 })} onType={(v) => updateSet(entry.id, set.id, { seconds: Math.round(Math.max(1, v)) })} />
      </div>
      <div class="btn-row" style={{ gridTemplateColumns: '1.4fr 1fr' }}>
        <button class="btn primary" onClick={() => { unlockAudio(); fired.current = false; setStart(Date.now()) }}><Play />Start timer</button>
        <button class="btn secondary" onClick={onDone}><Check />Set done</button>
      </div>
    </>
  )
  return (
    <>
      <div class="num center" style={{ fontSize: 64, fontWeight: 800, margin: '14px 0 4px' }}>{fmtClock(Math.ceil(left))}</div>
      <div class="progress" style={{ margin: '0 4px 16px' }}><i style={{ width: `${Math.min(100, (held / target) * 100)}%`, transition: 'width .2s linear' }} /></div>
      <div class="btn-row">
        <button class="btn secondary" onClick={() => setStart(null)}><RotateCcw />Reset</button>
        <button class="btn primary" onClick={() => { fired.current = true; finish(held) }}><Square />Stop now</button>
      </div>
    </>
  )
}

function ExerciseList({ s, reorder, nextId }: { s: Session; reorder: boolean; nextId?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useSortable(ref, moveInWorkout, reorder)
  return (
    <div ref={ref} class={'wk-list' + (reorder ? ' reorder' : '')}>
      {s.exercises.map((e) => <ExerciseCard key={e.id} e={e} reorder={reorder} nextId={nextId} />)}
    </div>
  )
}

function ExerciseCard({ e, reorder, nextId }: { e: SessionExercise; reorder: boolean; nextId?: string }) {
  const doneN = e.sets.filter((x) => x.done).length
  const all = doneN === e.sets.length
  if (reorder) return (
    <div class="card row" style={{ padding: '10px 12px 10px 16px', minHeight: 60 }}>
      <div class="grow"><div class="t ellipsis">{e.name}</div><div class="s">{plural(e.sets.length, 'set')}</div></div>
      <div class="handle" aria-label="Drag to move"><GripVertical /></div>
    </div>
  )
  return (
    <div class={'card ex-card' + (all ? ' all' : '')}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 18, fontWeight: 750 }} class="ellipsis">{e.name}</div>
          <div class="sub" style={{ fontSize: 14, marginTop: 2 }}>
            {doneN} of {e.sets.length} done · rest {fmtClock(e.rest)}
          </div>
        </div>
        <button class="icon-btn" aria-label={`Options for ${e.name}`} onClick={() => openExerciseMenu(e)}><Ellipsis /></button>
      </div>
      {e.sets.map((x, i) => (
        <div key={x.id} class={'set-row' + (x.done ? ' done' : '') + (x.id === nextId ? ' next' : '')}>
          <div class="set-n num">{i + 1}</div>
          <button class="set-v num" onClick={() => openSetEditor(e.id, x.id)}>{setText(e, x)}</button>
          <button class={'set-check' + (x.done ? ' on' : '')} aria-label={x.done ? `Undo set ${i + 1}` : `Mark set ${i + 1} done`}
            onClick={() => {
              if (x.done) undoSet(e.id, x.id)
              else { buzz(15); const hit = completeSet(e.id, x.id); if (hit) { sound('record'); toast('New record', `${hit.exercise}: ${hit.text}`, 'gold') } }
            }}><Check /></button>
        </div>
      ))}
      <button class="add-set" onClick={() => addSet(e.id)}><Plus />Add set</button>
    </div>
  )
}

/* ---------- sheets ---------- */
function openSetEditor(entryId: string, setId: string) {
  const id = openSheet(() => <SetEditor />)
  function SetEditor() {
    const e = useDB((d) => d.active?.exercises.find((x) => x.id === entryId))
    const x = e?.sets.find((y) => y.id === setId)
    if (!e || !x) { setTimeout(() => closeSheet(id)); return <div /> }
    const n = e.sets.indexOf(x) + 1
    const t = e.tracking
    const up = (p: Partial<SetEntry>) => updateSet(e.id, x.id, p)
    return (
      <SheetFrame title={`${e.name}, set ${n}`}>
        <div class="step-grid" style={t === 'reps' || t === 'time' ? { gridTemplateColumns: '1fr' } : undefined}>
          {(t === 'weightReps' || t === 'weightDistance') &&
            <Stepper value={showW(x.kg)} unit={unit()} onDec={() => up({ kg: stepW(x.kg, -1) })} onInc={() => up({ kg: stepW(x.kg, 1) })} onType={(v) => up({ kg: Math.max(0, fromShow(v)) })} />}
          {(t === 'weightReps' || t === 'reps') &&
            <Stepper value={x.reps} unit="reps" decimals={0} onDec={() => up({ reps: Math.max(0, x.reps - 1) })} onInc={() => up({ reps: x.reps + 1 })} onType={(v) => up({ reps: Math.round(Math.max(0, v)) })} />}
          {t === 'time' &&
            <Stepper value={x.seconds} unit="seconds" decimals={0} onDec={() => up({ seconds: Math.max(1, x.seconds - 5) })} onInc={() => up({ seconds: x.seconds + 5 })} onType={(v) => up({ seconds: Math.round(Math.max(1, v)) })} />}
          {t === 'weightDistance' &&
            <Stepper value={x.meters} unit="meters" decimals={0} onDec={() => up({ meters: Math.max(0, x.meters - 5) })} onInc={() => up({ meters: x.meters + 5 })} onType={(v) => up({ meters: Math.round(Math.max(0, v)) })} />}
        </div>
        <div class="dialog-actions">
          {x.done
            ? <button class="btn secondary" onClick={() => { undoSet(e.id, x.id); closeSheet(id) }}><RotateCcw />Mark as not done</button>
            : <button class="btn primary" onClick={() => { closeSheet(id); const hit = completeSet(e.id, x.id); if (hit) { sound('record'); toast('New record', `${hit.exercise}: ${hit.text}`, 'gold') } }}><Check />Set done</button>}
          {e.sets.length > 1 && <button class="btn danger" onClick={() => { removeSet(e.id, x.id); closeSheet(id) }}><Trash2 />Remove this set</button>}
        </div>
      </SheetFrame>
    )
  }
}

function openExerciseMenu(e: SessionExercise) {
  const id = openSheet(() => <Menu />)
  function Menu() {
    const cur = useDB((d) => d.active?.exercises.find((x) => x.id === e.id))
    if (!cur) { setTimeout(() => closeSheet(id)); return <div /> }
    return (
      <SheetFrame title={cur.name}>
        <div class="card" style={{ padding: '12px 14px' }}>
          <MiniStep label="Rest between sets" value={fmtClock(cur.rest)}
            onDec={() => setEntryRest(cur.id, Math.max(0, cur.rest - 15))} onInc={() => setEntryRest(cur.id, Math.min(600, cur.rest + 15))} />
        </div>
        <div class="dialog-actions">
          <button class="btn secondary" onClick={() => { addSet(cur.id); closeSheet(id) }}><Plus />Add a set</button>
          <button class="btn danger" onClick={async () => {
            closeSheet(id)
            if (await confirm({ title: `Remove ${cur.name}?`, text: 'Its sets in this workout are removed too.', ok: 'Remove', danger: true })) removeFromWorkout(cur.id)
          }}><Trash2 />Remove from workout</button>
        </div>
      </SheetFrame>
    )
  }
}

function openMenu(setReorder: (v: boolean) => void) {
  const id = openSheet(() => (
    <SheetFrame title="Workout">
      <div class="dialog-actions" style={{ marginTop: 4 }}>
        <button class="btn secondary" onClick={() => { closeSheet(id); setTimeout(openRename, 240) }}><Pencil />Rename workout</button>
        <button class="btn secondary" onClick={() => { closeSheet(id); setTimeout(() => openExercisePicker('Add to workout', (ids) => addToWorkout(ids)), 240) }}><Plus />Add exercises</button>
        <button class="btn secondary" onClick={() => { closeSheet(id); setReorder(true) }}><ArrowUpDown />Reorder exercises</button>
        <button class="btn danger" onClick={async () => {
          closeSheet(id)
          if (await confirm({ title: 'Throw this workout away?', text: 'Nothing from it will be saved.', ok: 'Discard workout', danger: true })) { openWorkout(false); discardWorkout() }
        }}><Trash2 />Discard workout</button>
      </div>
    </SheetFrame>
  ))
}

function openRename() {
  let v = getDB().active?.name ?? ''
  const id = openSheet(() => (
    <SheetFrame title="Rename workout">
      <input class="input" value={v} maxLength={40} onInput={(e) => { v = (e.target as HTMLInputElement).value }}
        ref={(el) => { if (el) setTimeout(() => el.focus(), 350) }} onKeyDown={(e) => { if (e.key === 'Enter') { renameWorkout(v); closeSheet(id) } }} />
      <div class="spacer-v" />
      <button class="btn primary" onClick={() => { renameWorkout(v); closeSheet(id) }}>Save</button>
    </SheetFrame>
  ))
}

async function finish(s: Session) {
  const left = s.exercises.reduce((a, e) => a + e.sets.filter((x) => !x.done).length, 0)
  const anyDone = s.exercises.some((e) => e.sets.some((x) => x.done))
  if (!anyDone) {
    const ok = await confirm({ title: 'No sets done yet', text: 'Finish now and nothing will be saved.', ok: 'End without saving', danger: true, cancel: 'Keep training' })
    if (!ok) return
    openWorkout(false); discardWorkout(); return
  }
  if (left > 0) {
    const ok = await confirm({ title: 'Finish workout?', text: `${plural(left, 'set')} not done yet. Only done sets are saved.`, ok: 'Finish workout', cancel: 'Keep training' })
    if (!ok) return
  }
  const id = finishWorkout()
  openWorkout(false)
  if (id) { sound('done'); showSummary(id) }
}

/* ---------- after the workout ---------- */
export function Summary({ id }: { id: string }) {
  const s = useDB((d) => d.sessions.find((x) => x.id === id))
  const all = useDB((d) => d.sessions)
  const exercises = useDB((d) => d.exercises)
  if (!s) return null
  const recs = sessionRecords(s, all, fmtW)
  const prev = previousOf(s)
  return (
    <div class="workout summary">
      <div class="wk-body" style={{ paddingTop: 'calc(var(--st) + 16px)' }}>
        <div class="center" style={{ marginBottom: 10 }}>
          <div class="trophy"><Trophy /></div>
          <div style={{ fontSize: 30, fontWeight: 800, marginTop: 12, letterSpacing: '-.01em' }}>Workout done</div>
          <div class="sub" style={{ fontSize: 16, marginTop: 4 }}>Saved to your history.</div>
        </div>
        {recs.length > 0 && (
          <div class="card" style={{ borderColor: 'rgba(255,199,77,.35)', background: 'linear-gradient(180deg,#2a2413,#1b1b20)', margin: '16px 0' }}>
            <div class="label" style={{ color: 'var(--gold)' }}>{plural(recs.length, 'new record')}</div>
            {recs.map((r, i) => (
              <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 10 }}>
                <Trophy style={{ width: 20, height: 20, color: 'var(--gold)', flex: 'none' }} />
                <div><div style={{ fontWeight: 700, fontSize: 16 }}>{r.name}</div><div class="sub" style={{ fontSize: 14.5 }}>{r.text}</div></div>
              </div>
            ))}
          </div>
        )}
        <div style={{ marginTop: 18 }}><SessionBody s={s} exMap={new Map(exercises.map((e) => [e.id, e]))} compareTo={prev} /></div>
        <div class="spacer-v" />
        <button class="btn primary" onClick={() => showSummary(null)}><Check />Done</button>
      </div>
    </div>
  )
}

