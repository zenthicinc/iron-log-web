import { useEffect, useRef, useState } from 'preact/hooks'
import type { DB, Exercise, Plan, Session, SessionExercise, SetEntry, Settings, Weigh, WeekEdit } from './types'
import { CATALOG, seedPlans, FOREARMS, FOREARMS_NAME, FOREARMS_FOCUS, item } from './data/seed'
import { idbGetAll, idbPut } from './lib/idb'
import { uid } from './lib/util'
import { bestsFor, type Bests, e1rm } from './lib/stats'

const KEYS: (keyof DB)[] = ['exercises', 'deletedKeys', 'plans', 'sessions', 'active', 'rest', 'weighs', 'settings', 'seeded']
export const DEFAULT_SETTINGS: Settings = { unit: 'kg', startKg: 51, goalKg: 65, keepAwake: true, sound: true, workoutView: 'focus', swap: null, week: null, done: [] }

let db: DB = {
  exercises: [], deletedKeys: [], plans: [], sessions: [], active: null, rest: null, weighs: [],
  settings: DEFAULT_SETTINGS, seeded: 0,
}
const listeners = new Set<() => void>()
const dirty = new Set<keyof DB>()
let queued = false

export const getDB = () => db
function set(patch: Partial<DB>) {
  db = { ...db, ...patch }
  for (const k of Object.keys(patch) as (keyof DB)[]) dirty.add(k)
  listeners.forEach((l) => l())
  // Save right away (once per burst of changes), so nothing is lost if the app is closed
  // or reloads straight after a tap.
  if (!queued) { queued = true; queueMicrotask(() => { queued = false; flush() }) }
}
export async function flush() {
  if (!dirty.size) return
  const entries = [...dirty].map((k) => [k, db[k]] as [string, unknown])
  dirty.clear()
  try { await idbPut(entries) } catch (e) {
    // Keep the changes and try again soon, so a failed save never loses a tap.
    console.error('save failed', e)
    for (const [k] of entries) dirty.add(k as keyof DB)
    setTimeout(flush, 1000)
  }
}
if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush() })
  window.addEventListener('pagehide', () => { flush() })
}

export async function loadDB() {
  let stored: Record<string, unknown> = {}
  try { stored = await idbGetAll() } catch (e) { console.error(e) }
  const next: DB = { ...db }
  for (const k of KEYS) if (stored[k] !== undefined) (next as any)[k] = stored[k]
  next.settings = { ...DEFAULT_SETTINGS, ...(next.settings || {}) }
  if (!next.seeded) {
    next.exercises = CATALOG.map((e) => ({ ...e }))
    next.plans = seedPlans()
    next.seeded = 1
    next.settings = { ...next.settings, done: [...next.settings.done, THU_FOREARMS] }
    db = next
    KEYS.forEach((k) => dirty.add(k))
    await flush()
  } else {
    // Add built-in exercises that a newer version brings, without touching edited ones.
    const have = new Set(next.exercises.map((e) => e.id)), gone = new Set(next.deletedKeys)
    const fresh = CATALOG.filter((e) => !have.has(e.id) && !gone.has(e.id))
    if (fresh.length) { next.exercises = [...next.exercises, ...fresh]; dirty.add('exercises') }
    if (!next.settings.done.includes(THU_FOREARMS)) {
      next.plans = forearmThursday(next.plans)
      next.settings = { ...next.settings, done: [...next.settings.done, THU_FOREARMS] }
      dirty.add('plans'); dirty.add('settings')
    }
    db = next
    await flush()
  }
  try { await navigator.storage?.persist?.() } catch { /* not supported */ }
  listeners.forEach((l) => l())
}

/**
 * You asked for Thursday to be a short, heavy forearm and wrist day for boxing.
 * Runs once. Changes only the plan on Thursday, keeps any weights you already set,
 * and never touches finished workouts.
 */
const THU_FOREARMS = 'thu-forearms-1'
function forearmThursday(plans: Plan[]): Plan[] {
  const thu = plans.filter((p) => !p.daily && p.days.includes(4))
  if (thu.length !== 1) return plans
  const old = thu[0]
  const items = FOREARMS.map(item).map((it) => {
    const had = old.items.find((x) => x.exId === it.exId)
    return had && had.kg > 0 ? { ...it, kg: had.kg } : it
  })
  return plans.map((p) => (p.id === old.id ? { ...p, name: FOREARMS_NAME, focus: FOREARMS_FOCUS, items } : p))
}

export function useDB<T>(sel: (d: DB) => T): T {
  const [, force] = useState(0)
  // Always use the newest selector and compare with what was last drawn.
  const selRef = useRef(sel), last = useRef<T>(undefined as T)
  selRef.current = sel
  useEffect(() => {
    const l = () => { if (selRef.current(db) !== last.current) force((n) => n + 1) }
    listeners.add(l)
    l() // catch a change made between the first draw and now
    return () => { listeners.delete(l) }
  }, [])
  return (last.current = sel(db))
}

/* ---------- lookups ---------- */
export const exById = (id: string): Exercise | undefined => db.exercises.find((e) => e.id === id)
export function lastSetsFor(exId: string, before = Infinity): SetEntry[] {
  for (const s of db.sessions) {
    if (s.start >= before) continue
    const e = s.exercises.find((x) => x.exId === exId)
    if (e) { const done = e.sets.filter((x) => x.done); if (done.length) return done }
  }
  return []
}
export function plansForDay(day: number) { return db.plans.filter((p) => !p.daily && p.days.includes(day)) }

const DAY_MS = 86400000
const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
export const weekStart = (t = Date.now()) => { const d0 = dayStart(t); return d0 - ((new Date(d0).getDay() + 6) % 7) * DAY_MS }
/** Monday first: 1, 2, 3, 4, 5, 6, 0 */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

/** This week's changes, or null when the week runs as planned. */
export function weekEdit(): WeekEdit | null {
  const w = db.settings.week
  return w && w.start === weekStart() ? w : null
}

/** What is planned on a weekday this week, after any changes to the week. */
export function plansOn(day: number): Plan[] {
  const w = weekEdit()
  if (w && w.days[day]) return w.days[day].map((id) => db.plans.find((p) => p.id === id)).filter((p): p is Plan => !!p)
  return plansForDay(day)
}
export const isSkipped = (day: number) => !!weekEdit()?.skipped.includes(day)

/** Today's main workouts, after any switch made today. */
export function todaysPlans(): { plans: Plan[]; swapped: boolean; planned: Plan[] } {
  const now = Date.now(), planned = plansOn(new Date(now).getDay())
  const sw = db.settings.swap
  if (sw && sw.day === dayStart(now)) {
    if (sw.planId === 'rest') return { plans: [], swapped: true, planned }
    const p = db.plans.find((x) => x.id === sw.planId)
    if (p) return { plans: [p], swapped: true, planned }
  }
  return { plans: planned, swapped: false, planned }
}

/** Use another plan today, or 'rest', or null to go back to the plan for today. */
export function swapToday(planId: string | null) {
  const t0 = dayStart(Date.now()), w = weekEdit()
  // A rest day you pick stays a rest day: it never shows as missed later in the week.
  const rest = (w?.rest ?? []).filter((d) => d !== t0)
  if (planId === 'rest') rest.push(t0)
  const week = w || rest.length ? { ...(w ?? { start: weekStart(), days: {}, skipped: [] }), rest } : null
  updateSettings({ swap: planId ? { day: t0, planId } : null, week })
}

const trainedOn = (t: number) => db.sessions.some((s) => s.start >= t && s.start < t + DAY_MS)

const isDailyPlan = (id?: string) => !!id && !!db.plans.find((p) => p.id === id)?.daily

/** Every planned workout earlier this week (from Monday) that was not done, one entry per day. */
function missedDays(): { plan: Plan; day: number }[] {
  const today0 = dayStart(Date.now())
  const out: { plan: Plan; day: number }[] = []
  for (let t = weekStart(); t < today0; t += DAY_MS) {
    const d = new Date(t).getDay()
    if (isSkipped(d) || weekEdit()?.rest?.includes(t)) continue
    // Any workout trained that day counts for that day, even one you switched to.
    if (db.sessions.some((s) => s.start >= t && s.start < t + DAY_MS && !isDailyPlan(s.planId))) continue
    for (const p of plansOn(d)) {
      // A plan also counts as done if you trained it on any later day.
      if (!db.sessions.some((s) => s.start >= t && s.planId === p.id)) out.push({ plan: p, day: d })
    }
  }
  // A plan that is also today's plan is not a missed one to make up.
  const todays = new Set(todaysPlans().plans.map((p) => p.id))
  return out.filter((x) => !todays.has(x.plan.id))
}
/** Weekdays this week that show as missed. */
export const missedWeekdays = () => new Set(missedDays().map((x) => x.day))

/**
 * Workouts planned earlier this week that were not done, newest first.
 * A plan missed on two days shows once, with its latest day.
 */
export function missedThisWeek(): { plan: Plan; day: number }[] {
  const out: { plan: Plan; day: number }[] = []
  for (const x of missedDays().reverse()) if (!out.some((y) => y.plan.id === x.plan.id)) out.push(x)
  return out
}

/** Ways to catch up on a missed workout, with what each one does to the rest of the week. */
export interface CatchUp { days: Record<number, string[]>; dropped: Plan | null; droppedDay: number; firstDay: number }
function catchUp(missed: Plan, stopAtExtra: boolean): CatchUp | null {
  // Start today, or tomorrow if you already trained today.
  const t0 = dayStart(Date.now())
  const from = trainedOn(t0) ? t0 + DAY_MS : t0
  const days: number[] = []
  for (let t = from; t < weekStart() + 7 * DAY_MS; t += DAY_MS) days.push(new Date(t).getDay())
  if (!days.length) return null
  const ids = (d: number) => plansOn(d).map((p) => p.id)
  // The "extra" day is the one you can most easily drop: a plan that only comes once a week.
  let end = days.length - 1
  if (stopAtExtra) {
    const once = (d: number) => { const p = plansOn(d); return p.length === 1 && p[0].id !== missed.id && p[0].days.length === 1 }
    const i = days.findIndex(once)
    if (i < 0 || i === end) return null
    end = i
  }
  const out: Record<number, string[]> = {}
  let carry = [missed.id]
  for (let i = 0; i <= end; i++) { const was = ids(days[i]); out[days[i]] = carry; carry = was }
  const droppedId = carry[0]
  return { days: out, dropped: droppedId ? db.plans.find((p) => p.id === droppedId) ?? null : null, droppedDay: days[end], firstDay: days[0] }
}
export const moveWeekPlan = (missed: Plan) => catchUp(missed, false)
export const dropExtraPlan = (missed: Plan) => catchUp(missed, true)

function editWeek(f: (w: WeekEdit) => WeekEdit, clearSwap = false) {
  const w = weekEdit() ?? { start: weekStart(), days: {}, skipped: [] }
  const week = f({ ...w, days: { ...w.days }, skipped: [...w.skipped], rest: [...(w.rest ?? [])] })
  updateSettings(clearSwap ? { week, swap: null } : { week })
}
/** Skips every day this week where a plan shows as missed, so it never comes back once handled. */
const withSkipped = (w: WeekEdit, planId: string) => {
  const days = missedDays().filter((x) => x.plan.id === planId).map((x) => x.day)
  return [...w.skipped, ...days.filter((d) => !w.skipped.includes(d))]
}
/** Apply a catch-up plan. The missed workout stops counting as missed. */
export function applyCatchUp(c: CatchUp, planId: string) {
  // A switch you made for today only goes away if the new plan changes today.
  const today = new Date().getDay()
  editWeek((w) => ({ ...w, days: { ...w.days, ...c.days }, skipped: withSkipped(w, planId) }), today in c.days)
}
/** Leave a missed workout. It stops showing as missed. */
export function skipMissed(planId: string) {
  editWeek((w) => ({ ...w, skipped: withSkipped(w, planId) }))
}
/** Put this week back to your normal plan. Finished workouts stay. */
export function resetWeek() {
  const rest = weekEdit()?.rest
  updateSettings({ week: rest?.length ? { start: weekStart(), days: {}, skipped: [], rest } : null })
}
/** True when this week has changes you made, like a moved or skipped day. */
export function weekChanged() {
  const w = weekEdit()
  return !!w && (Object.keys(w.days).length > 0 || w.skipped.length > 0)
}

/* ---------- settings ---------- */
export const updateSettings = (p: Partial<Settings>) => set({ settings: { ...db.settings, ...p } })

/* ---------- exercises ---------- */
export function saveExercise(e: Exercise) {
  const i = db.exercises.findIndex((x) => x.id === e.id)
  set({ exercises: i >= 0 ? db.exercises.map((x) => (x.id === e.id ? e : x)) : [...db.exercises, e] })
}
export function newExerciseId() { return 'c_' + uid() }
export function deleteExercise(id: string) {
  const ex = exById(id)
  set({
    exercises: db.exercises.filter((x) => x.id !== id),
    deletedKeys: ex && !ex.custom ? [...db.deletedKeys, id] : db.deletedKeys,
    plans: db.plans.map((p) => ({ ...p, items: p.items.filter((it) => it.exId !== id) })),
  })
}
export function toggleStar(id: string) {
  set({ exercises: db.exercises.map((x) => (x.id === id ? { ...x, starred: !x.starred } : x)) })
}

/* ---------- plans ---------- */
export function savePlan(p: Plan) {
  const i = db.plans.findIndex((x) => x.id === p.id)
  set({ plans: i >= 0 ? db.plans.map((x) => (x.id === p.id ? p : x)) : [...db.plans, p] })
}
export const deletePlan = (id: string) => set({ plans: db.plans.filter((p) => p.id !== id) })
export function copyPlan(id: string) {
  const p = db.plans.find((x) => x.id === id); if (!p) return
  const c: Plan = { ...p, id: uid(), name: p.name + ' copy', days: [], daily: false, items: p.items.map((i) => ({ ...i, id: uid() })) }
  const idx = db.plans.indexOf(p)
  set({ plans: [...db.plans.slice(0, idx + 1), c, ...db.plans.slice(idx + 1)] })
  return c.id
}
export function movePlan(from: number, to: number) {
  const a = [...db.plans]; const [x] = a.splice(from, 1); a.splice(to, 0, x); set({ plans: a })
}

/* ---------- body weight ---------- */
export function addWeigh(kg: number, date = Date.now()) {
  const w: Weigh = { id: uid(), date, kg }
  set({ weighs: [...db.weighs, w].sort((a, b) => b.date - a.date) })
}
export const deleteWeigh = (id: string) => set({ weighs: db.weighs.filter((w) => w.id !== id) })

/* ---------- history ---------- */
export const deleteSession = (id: string) => set({ sessions: db.sessions.filter((s) => s.id !== id) })

/* ---------- live workout ---------- */
function entryFor(exId: string, sets: number, repMin: number, repMax: number, kg: number, rest: number, seconds: number, meters: number, note: string): SessionExercise {
  const ex = exById(exId)
  const last = lastSetsFor(exId)
  return {
    id: uid(), exId, name: ex?.name ?? exId, tracking: ex?.tracking ?? 'weightReps', perSide: ex?.perSide ?? false,
    rest, repMin, repMax, note,
    sets: Array.from({ length: Math.max(1, sets) }, (_, n) => {
      const prev = last[n] ?? last[last.length - 1]
      return {
        id: uid(), done: false,
        kg: prev ? prev.kg : kg,
        reps: prev ? prev.reps : repMax,
        seconds: prev ? prev.seconds : seconds,
        meters: prev ? prev.meters : meters,
      }
    }),
  }
}
export function startWorkout(planId?: string) {
  const p = planId ? db.plans.find((x) => x.id === planId) : undefined
  const s: Session = {
    id: uid(), planId: p?.id, name: p?.name ?? 'Workout', start: Date.now(),
    exercises: p ? p.items.filter((i) => exById(i.exId)).map((i) => entryFor(i.exId, i.sets, i.repMin, i.repMax, i.kg, i.rest, i.seconds, i.meters, i.note)) : [],
  }
  set({ active: s, rest: null })
}
function setActive(fn: (s: Session) => Session) { if (db.active) set({ active: fn(db.active) }) }
export function renameWorkout(name: string) { setActive((s) => ({ ...s, name: name.trim() || s.name })) }
export function addToWorkout(exIds: string[]) {
  setActive((s) => ({ ...s, exercises: [...s.exercises, ...exIds.map((id) => entryFor(id, 3, 8, 12, 0, 90, 30, 40, ''))] }))
}
export function removeFromWorkout(entryId: string) { setActive((s) => ({ ...s, exercises: s.exercises.filter((e) => e.id !== entryId) })) }
export function moveInWorkout(from: number, to: number) {
  setActive((s) => { const a = [...s.exercises]; const [x] = a.splice(from, 1); a.splice(to, 0, x); return { ...s, exercises: a } })
}
export function updateSet(entryId: string, setId: string, patch: Partial<SetEntry>) {
  setActive((s) => ({
    ...s, exercises: s.exercises.map((e) => {
      if (e.id !== entryId) return e
      const idx = e.sets.findIndex((x) => x.id === setId)
      return {
        ...e, sets: e.sets.map((x, i) => {
          if (x.id === setId) return { ...x, ...patch }
          // A new weight carries on to the sets still to do.
          if (i > idx && !x.done && patch.kg !== undefined) return { ...x, kg: patch.kg }
          return x
        }),
      }
    }),
  }))
}
export function addSet(entryId: string) {
  setActive((s) => ({
    ...s, exercises: s.exercises.map((e) => {
      if (e.id !== entryId) return e
      const l = e.sets[e.sets.length - 1]
      return { ...e, sets: [...e.sets, { id: uid(), done: false, kg: l?.kg ?? 0, reps: l?.reps ?? e.repMax, seconds: l?.seconds ?? 30, meters: l?.meters ?? 40 }] }
    }),
  }))
}
export function removeSet(entryId: string, setId: string) {
  setActive((s) => ({ ...s, exercises: s.exercises.map((e) => (e.id === entryId && e.sets.length > 1 ? { ...e, sets: e.sets.filter((x) => x.id !== setId) } : e)) }))
}
export function setEntryRest(entryId: string, rest: number) {
  setActive((s) => ({ ...s, exercises: s.exercises.map((e) => (e.id === entryId ? { ...e, rest } : e)) }))
}

export interface RecordHit { exercise: string; text: string }
const bestsCache = new Map<string, Bests>()
function bests(exId: string) {
  let b = bestsCache.get(exId)
  if (!b) { b = bestsFor(exId, db.sessions); bestsCache.set(exId, b) }
  return b
}
/** Marks a set done, starts the rest timer and returns a new record, if any. */
export function completeSet(entryId: string, setId: string): RecordHit | null {
  const s = db.active; if (!s) return null
  const e = s.exercises.find((x) => x.id === entryId); const st = e?.sets.find((x) => x.id === setId)
  if (!e || !st) return null
  const now = Date.now()
  updateSet(entryId, setId, { done: true, doneAt: now })
  // Records, measured against finished workouts plus earlier sets today.
  let hit: RecordHit | null = null
  const b = bests(e.exId)
  const today = e.sets.filter((x) => x.done && x.id !== setId)
  if (e.tracking === 'weightReps' && st.kg > 0 && st.reps > 0) {
    const prevKg = Math.max(b.kg, ...today.map((x) => x.kg))
    const prevE = Math.max(b.e1rm, ...today.map((x) => e1rm(x.kg, x.reps)))
    if (b.count > 0 && st.kg > prevKg) hit = { exercise: e.name, text: 'Heaviest weight yet' }
    else if (b.count > 0 && e1rm(st.kg, st.reps) > prevE + 0.01) hit = { exercise: e.name, text: 'Best estimated max yet' }
  } else if (e.tracking === 'reps' && b.count > 0 && st.reps > Math.max(b.reps, ...today.map((x) => x.reps))) {
    hit = { exercise: e.name, text: 'Most reps yet' }
  } else if (e.tracking === 'time' && b.count > 0 && st.seconds > Math.max(b.seconds, ...today.map((x) => x.seconds))) {
    hit = { exercise: e.name, text: 'Longest hold yet' }
  }
  // Rest, unless that was the very last set.
  const cur = db.active!
  const remaining = cur.exercises.some((x) => x.sets.some((y) => !y.done))
  if (remaining && e.rest > 0) {
    const nxt = nextSet(cur)
    set({ rest: { endsAt: now + e.rest * 1000, total: e.rest, label: nxt ? `${nxt.entry.name}, set ${nxt.index + 1}` : '', setId } })
  } else set({ rest: null })
  return hit
}
export function undoSet(entryId: string, setId: string) {
  updateSet(entryId, setId, { done: false, doneAt: undefined })
  // Undoing the set you just finished also stops the rest it started.
  if (db.rest?.setId === setId) set({ rest: null })
}
export function nextSet(s: Session | null) {
  if (!s) return null
  for (const entry of s.exercises) {
    const index = entry.sets.findIndex((x) => !x.done)
    if (index >= 0) return { entry, index, set: entry.sets[index] }
  }
  return null
}
export function changeRest(delta: number) {
  const r = db.rest; if (!r) return
  const endsAt = Math.max(Date.now(), r.endsAt + delta * 1000)
  set({ rest: { ...r, endsAt, total: Math.max(r.total + delta, 1) } })
}
export const skipRest = () => set({ rest: null })
export function finishWorkout(): string | null {
  const s = db.active; if (!s) return null
  const done: Session = {
    ...s, end: Date.now(),
    exercises: s.exercises.map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) })).filter((e) => e.sets.length),
  }
  bestsCache.clear()
  if (!done.exercises.length) { set({ active: null, rest: null }); return null }
  set({ active: null, rest: null, sessions: [done, ...db.sessions] })
  return done.id
}
export function discardWorkout() { set({ active: null, rest: null }) }

/* ---------- backup ---------- */
export function exportData() {
  return JSON.stringify({ app: 'iron-log', version: 1, exported: Date.now(), data: { ...db, rest: null } }, null, 1)
}
export function importData(text: string) {
  const j = JSON.parse(text)
  if (j?.app !== 'iron-log' || !j.data || !Array.isArray(j.data.exercises) || !Array.isArray(j.data.plans)) throw new Error('This is not an Iron Log backup.')
  const d = j.data as DB
  bestsCache.clear()
  set({
    exercises: d.exercises, deletedKeys: d.deletedKeys ?? [], plans: d.plans, sessions: d.sessions ?? [], active: null, rest: null,
    weighs: d.weighs ?? [], settings: { ...DEFAULT_SETTINGS, ...d.settings }, seeded: 1,
  })
}
export function resetAll() {
  bestsCache.clear()
  set({ exercises: CATALOG.map((e) => ({ ...e })), deletedKeys: [], plans: seedPlans(), sessions: [], active: null, rest: null, weighs: [], settings: DEFAULT_SETTINGS, seeded: 1 })
}
