import { useEffect, useState } from 'preact/hooks'
import type { DB, Exercise, Plan, Session, SessionExercise, SetEntry, Settings, Weigh } from './types'
import { CATALOG, seedPlans } from './data/seed'
import { idbGetAll, idbPut } from './lib/idb'
import { uid } from './lib/util'
import { bestsFor, type Bests, e1rm } from './lib/stats'

const KEYS: (keyof DB)[] = ['exercises', 'deletedKeys', 'plans', 'sessions', 'active', 'rest', 'weighs', 'settings', 'seeded']
export const DEFAULT_SETTINGS: Settings = { unit: 'kg', startKg: 51, goalKg: 65, keepAwake: true, sound: true, workoutView: 'focus', swap: null }

let db: DB = {
  exercises: [], deletedKeys: [], plans: [], sessions: [], active: null, rest: null, weighs: [],
  settings: DEFAULT_SETTINGS, seeded: 0,
}
const listeners = new Set<() => void>()
const dirty = new Set<keyof DB>()
let timer: number | undefined

export const getDB = () => db
function set(patch: Partial<DB>) {
  db = { ...db, ...patch }
  for (const k of Object.keys(patch) as (keyof DB)[]) dirty.add(k)
  listeners.forEach((l) => l())
  clearTimeout(timer)
  timer = window.setTimeout(flush, 250)
}
export async function flush() {
  if (!dirty.size) return
  const entries = [...dirty].map((k) => [k, db[k]] as [string, unknown])
  dirty.clear()
  try { await idbPut(entries) } catch (e) { console.error('save failed', e) }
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
    db = next
    KEYS.forEach((k) => dirty.add(k))
    await flush()
  } else {
    // Add built-in exercises that a newer version brings, without touching edited ones.
    const have = new Set(next.exercises.map((e) => e.id)), gone = new Set(next.deletedKeys)
    const fresh = CATALOG.filter((e) => !have.has(e.id) && !gone.has(e.id))
    if (fresh.length) { next.exercises = [...next.exercises, ...fresh]; dirty.add('exercises') }
    db = next
  }
  try { await navigator.storage?.persist?.() } catch { /* not supported */ }
  listeners.forEach((l) => l())
}

export function useDB<T>(sel: (d: DB) => T): T {
  const [, force] = useState(0)
  useEffect(() => {
    let last = sel(db)
    const l = () => { const v = sel(db); if (v !== last) { last = v; force((n) => n + 1) } }
    listeners.add(l)
    return () => { listeners.delete(l) }
  }, [])
  return sel(db)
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

/** Today's main workouts, after any switch made today. */
export function todaysPlans(): { plans: Plan[]; swapped: boolean; planned: Plan[] } {
  const now = Date.now(), planned = plansForDay(new Date(now).getDay())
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
  updateSettings({ swap: planId ? { day: dayStart(Date.now()), planId } : null })
}

/**
 * Workouts planned earlier this week (from Monday) that were not done.
 * A plan counts as done if it was trained on its day or any day after it.
 */
export function missedThisWeek(): { plan: Plan; day: number }[] {
  const today0 = dayStart(Date.now())
  const wd = new Date(today0).getDay()
  const monday = today0 - ((wd + 6) % 7) * DAY_MS
  const out: { plan: Plan; day: number }[] = []
  for (let t = monday; t < today0; t += DAY_MS) {
    const d = new Date(t).getDay()
    for (const p of plansForDay(d)) {
      const done = db.sessions.some((s) => s.start >= t && (s.planId === p.id || (s.start < t + DAY_MS && !s.planId)))
      if (!done && !out.some((x) => x.plan.id === p.id)) out.push({ plan: p, day: d })
    }
  }
  // A plan that is also today's plan is not a missed one to make up.
  const todays = new Set(todaysPlans().plans.map((p) => p.id))
  return out.filter((x) => !todays.has(x.plan.id)).reverse()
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
    set({ rest: { endsAt: now + e.rest * 1000, total: e.rest, label: nxt ? `${nxt.entry.name}, set ${nxt.index + 1}` : '' } })
  } else set({ rest: null })
  return hit
}
export function undoSet(entryId: string, setId: string) { updateSet(entryId, setId, { done: false, doneAt: undefined }) }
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
