import { useState } from 'preact/hooks'
import { Scale, Flame, Trophy, Clock, Layers as LayersIcon, ChevronRight, Trash2, Plus, Dumbbell, TrendingUp, CalendarDays, Timer } from 'lucide-preact'
import { useDB, addWeigh, deleteWeigh, deleteSession, getDB, exById } from '../store'
import { push, pop } from '../nav'
import { LineChart, BarChart } from '../components/Chart'
import { Back, Seg, Stepper, SheetFrame, openSheet, closeSheet, confirm, toast } from '../components/ui'
import { BodyPair, Thumb } from '../components/Body'
import { weeklyCounts, streakWeeks, sessionStats, exerciseSeries, muscleSets, type Metric, e1rm } from '../lib/stats'
import { fmtW, showW, toShow, fromShow, unit, fmtVolume, round1 } from '../lib/units'
import { fmtDay, fmtDate, fmtDuration, fmtClock, plural, DAY } from '../lib/util'
import { muscleName } from '../data/muscles'
import type { Session, SessionExercise, SetEntry, Muscle } from '../types'

/* ---------- log body weight ---------- */
export function openLogWeight() {
  const d = getDB()
  let kg = d.weighs[0]?.kg ?? d.settings.startKg
  const id = openSheet(() => <LogWeight />)
  function LogWeight() {
    const [v, setV] = useState(kg)
    const change = (n: number) => { kg = Math.max(20, Math.min(300, n)); setV(kg) }
    const step = unit() === 'lb' ? 1 / 2.2046226218 : 0.1
    return (
      <SheetFrame title="Log your weight">
        <p class="dialog-text">Weigh yourself in the morning before you eat, so each weigh-in is fair.</p>
        <Stepper value={showW(v)} unit={unit()} decimals={1}
          onDec={() => change(round1(v - step))} onInc={() => change(round1(v + step))}
          onType={(n) => change(fromShow(n))} />
        <div class="spacer-v" />
        <button class="btn primary" onClick={() => { addWeigh(round1(kg)); closeSheet(id); toast('Weight saved', fmtW(kg)) }}>Save</button>
      </SheetFrame>
    )
  }
}

/* ---------- describe sets ---------- */
export function setText(e: Pick<SessionExercise, 'tracking' | 'perSide'>, x: SetEntry) {
  const side = e.perSide ? ' each side' : ''
  if (e.tracking === 'weightReps') return x.kg > 0 ? `${fmtW(x.kg)} × ${x.reps}${side}` : `${x.reps} reps${side}`
  if (e.tracking === 'reps') return `${x.reps} reps${side}`
  if (e.tracking === 'time') return `${fmtClock(x.seconds)}${side}`
  return `${fmtW(x.kg)} · ${x.meters} m`
}

/* ---------- progress tab ---------- */
export function Progress() {
  const sessions = useDB((d) => d.sessions)
  const weighs = useDB((d) => d.weighs)
  const settings = useDB((d) => d.settings)
  const exercises = useDB((d) => d.exercises)
  const weeks = weeklyCounts(sessions, 8)
  const streak = streakWeeks(sessions)
  const monthAgo = Date.now() - 30 * DAY
  const month = sessions.filter((s) => s.start >= monthAgo)
  const monthVol = month.reduce((a, s) => a + sessionStats(s).volume, 0)
  const monthTime = month.reduce((a, s) => a + sessionStats(s).duration, 0)

  // Exercises with history, most logged first.
  const counts = new Map<string, number>()
  for (const s of sessions) for (const e of s.exercises) counts.set(e.exId, (counts.get(e.exId) ?? 0) + 1)
  const trained = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id).filter((id) => exercises.some((e) => e.id === id))
  const [exId, setExId] = useState<string | null>(null)
  const cur = exId && trained.includes(exId) ? exId : trained[0]

  return (
    <>
      <div class="topbar"><div class="label">Your progress</div></div>
      <div class="big-title">Progress</div>

      <div class="stat-grid">
        <div class="stat"><Flame class="ic" /><div class="v">{plural(streak, 'week')}</div><div class="k">Streak</div></div>
        <div class="stat"><CalendarDays class="ic" /><div class="v">{month.length}</div><div class="k">Workouts in 30 days</div></div>
        <div class="stat"><LayersIcon class="ic" /><div class="v">{fmtVolume(monthVol)}</div><div class="k">Lifted in 30 days</div></div>
        <div class="stat"><Clock class="ic" /><div class="v">{month.length ? fmtDuration(monthTime) : '0 min'}</div><div class="k">Time in 30 days</div></div>
      </div>

      <div class="section">
        <div class="section-head"><div class="section-title">Workouts per week</div></div>
        <div class="card" style={{ padding: '14px 12px 8px' }}><BarChart bars={weeks} /></div>
      </div>

      <WeightCard weighs={weighs} startKg={settings.startKg} goalKg={settings.goalKg} />

      <div class="section">
        <div class="section-head"><div class="section-title">Exercise progress</div></div>
        {cur ? <ExerciseProgress exId={cur} options={trained} onPick={setExId} /> : (
          <div class="card empty"><TrendingUp /><div>Finish a workout and your lifts show up here.</div></div>
        )}
      </div>

      <div class="section">
        <div class="section-head">
          <div class="section-title">History</div>
          {sessions.length > 0 && <button class="section-link" onClick={() => push({ name: 'history' })}>See all</button>}
        </div>
        {sessions.length ? <SessionList sessions={sessions.slice(0, 5)} /> : <div class="card empty"><Dumbbell /><div>No workouts yet.</div></div>}
      </div>
    </>
  )
}

function WeightCard({ weighs, startKg, goalKg }: { weighs: { id: string; date: number; kg: number }[]; startKg: number; goalKg: number }) {
  const latest = weighs[0]?.kg ?? startKg
  const pts = [...weighs].reverse().map((w) => ({ t: w.date, v: showW(w.kg) }))
  const span = goalKg - startKg
  const pct = span === 0 ? 1 : Math.max(0, Math.min(1, (latest - startKg) / span))
  const left = round1(Math.abs(goalKg - latest))
  const reached = span >= 0 ? latest >= goalKg : latest <= goalKg
  return (
    <div class="section">
      <div class="section-head">
        <div class="section-title">Body weight</div>
        {weighs.length > 0 && <button class="section-link" onClick={() => push({ name: 'weights' })}>All weigh-ins</button>}
      </div>
      <div class="card">
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div class="label">Now</div>
            <div class="num" style={{ fontSize: 36, fontWeight: 800, marginTop: 4 }}>{fmtW(latest)}</div>
          </div>
          <button class="pill-btn accent" onClick={openLogWeight}><Plus />Log weight</button>
        </div>
        <div style={{ marginTop: 14 }}>
          <div class="progress"><i style={{ width: `${pct * 100}%` }} /></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: 14, fontWeight: 600 }}>
            <span class="muted">Start {fmtW(startKg)}</span>
            <span class={reached ? '' : 'sub'} style={reached ? { color: 'var(--green)' } : undefined}>{reached ? 'Goal reached' : `${fmtW(left)} to go`}</span>
            <span class="muted">Goal {fmtW(goalKg)}</span>
          </div>
        </div>
        {pts.length > 1 && <div style={{ marginTop: 14 }}><LineChart points={pts} goal={showW(goalKg)} fmt={(v) => `${round1(v)} ${unit()}`} /></div>}
        {pts.length <= 1 && <div class="muted" style={{ fontSize: 14.5, marginTop: 12 }}>Log your weight once a month to see the line grow.</div>}
      </div>
    </div>
  )
}

const METRICS: Record<string, { id: Metric; name: string }[]> = {
  weightReps: [{ id: 'best', name: 'Best' }, { id: 'top', name: 'Heaviest' }, { id: 'volume', name: 'Volume' }],
  reps: [{ id: 'reps', name: 'Most reps' }],
  time: [{ id: 'time', name: 'Longest' }],
  weightDistance: [{ id: 'top', name: 'Heaviest' }],
}
export function ExerciseProgress({ exId, options, onPick }: { exId: string; options?: string[]; onPick?: (id: string) => void }) {
  const sessions = useDB((d) => d.sessions)
  const ex = exById(exId)
  const ms = METRICS[ex?.tracking ?? 'weightReps']
  const [metric, setMetric] = useState<Metric>(ms[0].id)
  const m = ms.some((x) => x.id === metric) ? metric : ms[0].id
  const raw = exerciseSeries(exId, sessions, m)
  const pts = raw.map((p) => ({ t: p.t, v: m === 'reps' || m === 'time' ? p.v : toShow(p.v) }))
  const fmt = (v: number) => (m === 'reps' ? `${Math.round(v)} reps` : m === 'time' ? fmtClock(v) : m === 'volume' ? `${Math.round(v).toLocaleString('en-US')} ${unit()}` : `${round1(v)} ${unit()}`)
  const first = pts[0]?.v ?? 0, last = pts[pts.length - 1]?.v ?? 0
  const change = last - first
  const pick = () => {
    if (!options || !onPick) return
    const id = openSheet(() => (
      <SheetFrame title="Pick an exercise">
        <div class="list">
          {options.map((o) => { const e = exById(o); if (!e) return null
            return (
              <button key={o} class="row tap" onClick={() => { onPick(o); closeSheet(id) }}>
                <Thumb primary={e.primary} secondary={e.secondary} />
                <div class="grow"><div class="t">{e.name}</div></div>
                {o === exId && <span class="badge">Showing</span>}
              </button>
            ) })}
        </div>
      </SheetFrame>
    ))
  }
  if (!ex) return null
  return (
    <div class="card">
      {options && (
        <button class="row tap" style={{ padding: 0, minHeight: 0, marginBottom: 14 }} onClick={pick}>
          <Thumb primary={ex.primary} secondary={ex.secondary} />
          <div class="grow"><div class="t">{ex.name}</div><div class="s">Tap to pick another exercise</div></div>
          <ChevronRight class="chev" />
        </button>
      )}
      {ms.length > 1 && <Seg value={m} options={ms} onChange={setMetric} />}
      {pts.length ? (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', margin: '14px 2px 6px' }}>
            <div>
              <div class="label">{m === 'best' ? 'Best estimated max' : m === 'volume' ? 'Total lifted' : 'Latest'}</div>
              <div class="num" style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>{fmt(last)}</div>
            </div>
            {pts.length > 1 && <span class={'badge' + (change >= 0 ? ' green' : '')}>{change >= 0 ? '+' : ''}{fmt(change)}</span>}
          </div>
          <LineChart points={pts} fmt={fmt} />
          {m === 'best' && <div class="muted" style={{ fontSize: 13.5, marginTop: 8 }}>Best is the most you could lift once, worked out from your weight and reps.</div>}
        </>
      ) : <div class="muted" style={{ marginTop: 12 }}>No sets logged yet.</div>}
    </div>
  )
}

/* ---------- history ---------- */
export function SessionList({ sessions }: { sessions: Session[] }) {
  return (
    <div class="list">
      {sessions.map((s) => {
        const st = sessionStats(s)
        return (
          <button key={s.id} class="row tap" onClick={() => push({ name: 'session', id: s.id })}>
            <div class="icon-btn" style={{ color: 'var(--accent)' }}><Flame /></div>
            <div class="grow">
              <div class="t ellipsis">{s.name}</div>
              <div class="s">{fmtDay(s.start)} · {fmtDuration(st.duration)} · {plural(st.sets, 'set')}</div>
            </div>
            <ChevronRight class="chev" />
          </button>
        )
      })}
    </div>
  )
}

export function History() {
  const sessions = useDB((d) => d.sessions)
  // Group by month.
  const groups: { key: string; items: Session[] }[] = []
  for (const s of sessions) {
    const d = new Date(s.start)
    const key = d.toLocaleString('en-US', { month: 'long', year: 'numeric' })
    const g = groups[groups.length - 1]
    if (g && g.key === key) g.items.push(s); else groups.push({ key, items: [s] })
  }
  return (
    <>
      <div class="topbar"><Back onClick={pop} /></div>
      <div class="big-title">History</div>
      {groups.length === 0 && <div class="card empty"><Dumbbell /><div>No workouts yet.</div></div>}
      {groups.map((g) => (
        <div key={g.key} class="section" style={{ marginTop: 18 }}>
          <div class="section-head"><div class="label">{g.key} · {plural(g.items.length, 'workout')}</div></div>
          <SessionList sessions={g.items} />
        </div>
      ))}
    </>
  )
}

export function Weights() {
  const weighs = useDB((d) => d.weighs)
  return (
    <>
      <div class="topbar"><Back onClick={pop} /><button class="pill-btn accent" onClick={openLogWeight}><Plus />Log weight</button></div>
      <div class="big-title">Weigh-ins</div>
      {weighs.length === 0 ? <div class="card empty"><Scale /><div>No weigh-ins yet.</div></div> : (
        <div class="list">
          {weighs.map((w, i) => {
            const prev = weighs[i + 1]
            const diff = prev ? w.kg - prev.kg : 0
            return (
              <div key={w.id} class="row">
                <div class="grow">
                  <div class="t num">{fmtW(w.kg)}</div>
                  <div class="s">{fmtDate(w.date, true)}{prev && Math.abs(diff) >= 0.05 ? ` · ${diff > 0 ? '+' : '−'}${fmtW(Math.abs(diff))}` : ''}</div>
                </div>
                <button class="icon-btn" aria-label="Delete weigh-in" onClick={async () => {
                  if (await confirm({ title: 'Delete this weigh-in?', text: `${fmtW(w.kg)} on ${fmtDate(w.date, true)}`, ok: 'Delete', danger: true })) deleteWeigh(w.id)
                }}><Trash2 /></button>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

/* ---------- one finished workout ---------- */
export function SessionDetail({ id }: { id: string }) {
  const s = useDB((d) => d.sessions.find((x) => x.id === id))
  const exercises = useDB((d) => d.exercises)
  if (!s) return <><div class="topbar"><Back onClick={pop} /></div><div class="card empty">This workout was deleted.</div></>
  return (
    <>
      <div class="topbar">
        <Back onClick={pop} />
        <button class="icon-btn" aria-label="Delete workout" onClick={async () => {
          if (await confirm({ title: 'Delete this workout?', text: 'Its sets leave your history and charts. You cannot undo this.', ok: 'Delete workout', danger: true })) { pop(); deleteSession(s.id) }
        }}><Trash2 /></button>
      </div>
      <SessionBody s={s} exMap={new Map(exercises.map((e) => [e.id, e]))} />
    </>
  )
}

export function SessionBody({ s, exMap, compareTo }: { s: Session; exMap: Map<string, any>; compareTo?: Session }) {
  const st = sessionStats(s)
  const ms = muscleSets(s, exMap)
  const primary = ms.filter(([, n]) => n >= 2).map(([m]) => m as Muscle)
  const secondary = ms.filter(([, n]) => n < 2).map(([m]) => m as Muscle)
  const top = ms.slice(0, 6)
  const max = Math.max(1, ...top.map(([, n]) => n))
  const prev = compareTo ? sessionStats(compareTo) : null
  const delta = (a: number, b: number, f: (n: number) => string) => {
    const d = a - b; if (Math.abs(d) < 0.5) return null
    return <span style={{ color: d > 0 ? 'var(--green)' : 'var(--sub)', fontSize: 13.5, fontWeight: 700 }}>{d > 0 ? '+' : '−'}{f(Math.abs(d))}</span>
  }
  return (
    <>
      <div class="label">{fmtDay(s.start)} · {new Date(s.start).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</div>
      <div class="big-title" style={{ marginTop: 6 }}>{s.name}</div>
      <div class="stat-grid">
        <div class="stat"><Clock class="ic" /><div class="v">{fmtDuration(st.duration)}</div><div class="k">Time</div></div>
        <div class="stat"><LayersIcon class="ic" /><div class="v">{st.sets}</div><div class="k">Sets {prev && delta(st.sets, prev.sets, (n) => String(Math.round(n)))}</div></div>
        {st.volume > 0
          ? <div class="stat"><Dumbbell class="ic" /><div class="v">{fmtVolume(st.volume)}</div><div class="k">Lifted {prev && delta(st.volume, prev.volume, (n) => fmtVolume(n))}</div></div>
          : <div class="stat"><Dumbbell class="ic" /><div class="v">{st.exercises}</div><div class="k">Exercises</div></div>}
        {st.reps > 0 || st.seconds === 0
          ? <div class="stat"><Trophy class="ic" /><div class="v">{st.reps}</div><div class="k">Reps {prev && delta(st.reps, prev.reps, (n) => String(Math.round(n)))}</div></div>
          : <div class="stat"><Timer class="ic" /><div class="v">{fmtClock(st.seconds)}</div><div class="k">Held</div></div>}
      </div>
      {prev && <div class="muted" style={{ fontSize: 14, margin: '10px 4px 0' }}>Compared with your last {s.name} on {fmtDate(compareTo!.start)}.</div>}

      {ms.length > 0 && (
        <div class="section">
          <div class="section-head"><div class="section-title">Muscles worked</div></div>
          <div class="card">
            <div style={{ padding: '0 28px' }}><BodyPair primary={primary} secondary={secondary} /></div>
            <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
              {top.map(([m, n]) => (
                <div key={m} style={{ display: 'grid', gridTemplateColumns: '108px 1fr 52px', alignItems: 'center', gap: 10, fontSize: 15, fontWeight: 600 }}>
                  <span>{muscleName(m as Muscle)}</span>
                  <div class="progress" style={{ height: 8 }}><i style={{ width: `${(n / max) * 100}%` }} /></div>
                  <span class="num sub" style={{ textAlign: 'right' }}>{round1(n)} {n === 1 ? 'set' : 'sets'}</span>
                </div>
              ))}
            </div>
            <div class="muted" style={{ fontSize: 13.5, marginTop: 12 }}>A helper muscle counts as half a set.</div>
          </div>
        </div>
      )}

      <div class="section">
        <div class="section-head"><div class="section-title">Exercises</div></div>
        <div class="list">
          {s.exercises.map((e) => {
            const ex = exMap.get(e.exId)
            const done = e.sets.filter((x) => x.done)
            const best = e.tracking === 'weightReps' ? Math.max(0, ...done.map((x) => e1rm(x.kg, x.reps))) : 0
            return (
              <button key={e.id} class="row tap" style={{ alignItems: 'flex-start' }} onClick={() => ex && push({ name: 'exercise', id: e.exId })}>
                {ex ? <Thumb primary={ex.primary} secondary={ex.secondary} /> : <div class="thumb" />}
                <div class="grow">
                  <div class="t">{e.name}</div>
                  <div style={{ display: 'grid', gap: 3, marginTop: 6 }}>
                    {done.map((x, i) => (
                      <div key={x.id} class="num" style={{ fontSize: 15, color: 'var(--sub)', fontWeight: 600 }}>
                        <span class="muted" style={{ display: 'inline-block', width: 22 }}>{i + 1}</span>{setText(e, x)}
                      </div>
                    ))}
                  </div>
                  {best > 0 && <div style={{ fontSize: 13.5, color: 'var(--accent2)', fontWeight: 650, marginTop: 6 }}>Best estimated max {fmtW(best)}</div>}
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </>
  )
}

/** The last finished workout of the same plan, to compare against. */
export function previousOf(s: Session) {
  return getDB().sessions.find((x) => x.id !== s.id && x.start < s.start && (s.planId ? x.planId === s.planId : x.name === s.name))
}
