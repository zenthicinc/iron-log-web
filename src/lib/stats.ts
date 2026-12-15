import type { Exercise, Muscle, Session, SessionExercise, SetEntry } from '../types'
import { startOfWeek, DAY } from './util'

export const e1rm = (kg: number, reps: number) => (reps <= 0 || kg <= 0 ? 0 : reps === 1 ? kg : Math.round(kg * (1 + reps / 30) * 2) / 2)

export interface Bests { kg: number; e1rm: number; reps: number; seconds: number; count: number }
export function bestsFor(exId: string, sessions: Session[]): Bests {
  const b: Bests = { kg: 0, e1rm: 0, reps: 0, seconds: 0, count: 0 }
  for (const s of sessions) for (const e of s.exercises) if (e.exId === exId) for (const x of e.sets) if (x.done) {
    b.count++; b.kg = Math.max(b.kg, x.kg); b.e1rm = Math.max(b.e1rm, e1rm(x.kg, x.reps))
    b.reps = Math.max(b.reps, x.reps); b.seconds = Math.max(b.seconds, x.seconds)
  }
  return b
}

export const setVolume = (e: SessionExercise, x: SetEntry) =>
  e.tracking === 'weightReps' ? x.kg * x.reps * (e.perSide ? 2 : 1) : e.tracking === 'weightDistance' ? 0 : 0

export function sessionStats(s: Session) {
  let sets = 0, reps = 0, volume = 0, seconds = 0
  for (const e of s.exercises) for (const x of e.sets) if (x.done) {
    sets++
    if (e.tracking === 'weightReps' || e.tracking === 'reps') reps += x.reps
    if (e.tracking === 'time') seconds += x.seconds
    volume += setVolume(e, x)
  }
  return { sets, reps, volume, seconds, exercises: s.exercises.filter((e) => e.sets.some((x) => x.done)).length, duration: (s.end ?? Date.now()) - s.start }
}

/** Sets per muscle: a primary muscle counts 1 per set, a secondary one counts half. */
export function muscleSets(s: Session, exs: Map<string, Exercise>) {
  const m = new Map<Muscle, number>()
  for (const e of s.exercises) {
    const ex = exs.get(e.exId); if (!ex) continue
    const n = e.sets.filter((x) => x.done).length; if (!n) continue
    ex.primary.forEach((p) => m.set(p, (m.get(p) ?? 0) + n))
    ex.secondary.forEach((p) => m.set(p, (m.get(p) ?? 0) + n / 2))
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}

export function weeklyCounts(sessions: Session[], weeks = 8) {
  const w0 = startOfWeek(Date.now())
  return Array.from({ length: weeks }, (_, i) => {
    const start = w0 - (weeks - 1 - i) * 7 * DAY, end = start + 7 * DAY
    const inWeek = sessions.filter((s) => s.start >= start && s.start < end)
    return { start, count: inWeek.length, volume: inWeek.reduce((a, s) => a + sessionStats(s).volume, 0) }
  })
}

export function streakWeeks(sessions: Session[]) {
  let w = startOfWeek(Date.now()), n = 0
  const has = (start: number) => sessions.some((s) => s.start >= start && s.start < start + 7 * DAY)
  if (!has(w)) w -= 7 * DAY // this week may not have started yet
  while (has(w)) { n++; w -= 7 * DAY }
  return n
}

export type Metric = 'best' | 'top' | 'volume' | 'reps' | 'time'
export function exerciseSeries(exId: string, sessions: Session[], metric: Metric) {
  const pts: { t: number; v: number }[] = []
  for (const s of [...sessions].reverse()) {
    const e = s.exercises.find((x) => x.exId === exId); if (!e) continue
    const d = e.sets.filter((x) => x.done); if (!d.length) continue
    let v = 0
    if (metric === 'best') v = Math.max(...d.map((x) => e1rm(x.kg, x.reps)))
    else if (metric === 'top') v = Math.max(...d.map((x) => x.kg))
    else if (metric === 'volume') v = d.reduce((a, x) => a + setVolume(e, x), 0)
    else if (metric === 'reps') v = Math.max(...d.map((x) => x.reps))
    else v = Math.max(...d.map((x) => x.seconds))
    pts.push({ t: s.start, v })
  }
  return pts
}

/** Records set in one finished workout, compared to every earlier one. */
export function sessionRecords(s: Session, all: Session[], w: (kg: number) => string) {
  const earlier = all.filter((x) => x.start < s.start)
  const out: { name: string; text: string }[] = []
  for (const e of s.exercises) {
    const b = bestsFor(e.exId, earlier); if (!b.count) continue
    const d = e.sets.filter((x) => x.done)
    if (e.tracking === 'weightReps') {
      const kg = Math.max(...d.map((x) => x.kg)), best = Math.max(...d.map((x) => e1rm(x.kg, x.reps)))
      if (kg > b.kg) out.push({ name: e.name, text: `Heaviest weight: ${w(kg)}` })
      else if (best > b.e1rm + 0.01) out.push({ name: e.name, text: 'Best estimated max' })
    } else if (e.tracking === 'reps') {
      const r = Math.max(...d.map((x) => x.reps)); if (r > b.reps) out.push({ name: e.name, text: `Most reps: ${r}` })
    } else if (e.tracking === 'time') {
      const t = Math.max(...d.map((x) => x.seconds)); if (t > b.seconds) out.push({ name: e.name, text: `Longest: ${t} s` })
    }
  }
  return out
}

/** Rough minutes for a plan: about 40 s per set plus its rest. */
export function planMinutes(items: { sets: number; rest: number; seconds: number }[]) {
  const sec = items.reduce((a, i) => a + i.sets * (45 + Math.max(i.seconds - 45, 0)) + i.sets * i.rest + 90, 0)
  return Math.max(5, Math.round(sec / 60 / 5) * 5)
}
