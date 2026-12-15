import { useEffect, useRef, useState } from 'preact/hooks'
import type { VNode } from 'preact'
import { Dumbbell, ListChecks, BookOpen, TrendingUp, ChevronUp, Timer } from 'lucide-preact'
import { useNav, setTab, openWorkout, type Tab, type Route } from './nav'
import { useDB, nextSet } from './store'
import { Layers } from './components/ui'
import { Today } from './screens/Today'
import { Plans, PlanEditor } from './screens/Plans'
import { Library, ExerciseDetail } from './screens/Library'
import { Progress, History, Weights, SessionDetail } from './screens/Progress'
import { SettingsScreen } from './screens/SettingsScreen'
import { Workout, Summary, RestWatcher, WakeKeeper } from './screens/Workout'
import { fmtClock } from './lib/util'

const TABS: { id: Tab; name: string; icon: (p: any) => VNode }[] = [
  { id: 'today', name: 'Today', icon: (p) => <Dumbbell {...p} /> },
  { id: 'plans', name: 'Plans', icon: (p) => <ListChecks {...p} /> },
  { id: 'library', name: 'Exercises', icon: (p) => <BookOpen {...p} /> },
  { id: 'progress', name: 'Progress', icon: (p) => <TrendingUp {...p} /> },
]
const ROOTS: Record<Tab, () => VNode> = { today: () => <Today />, plans: () => <Plans />, library: () => <Library />, progress: () => <Progress /> }

function routeView(r: Route) {
  switch (r.name) {
    case 'plan': return <PlanEditor id={r.id} />
    case 'exercise': return <ExerciseDetail id={r.id} />
    case 'session': return <SessionDetail id={r.id} />
    case 'settings': return <SettingsScreen />
    case 'weights': return <Weights />
    case 'history': return <History />
  }
}
const routeKey = (r: Route, i: number) => `${i}-${r.name}-${'id' in r ? r.id : ''}`

function TabStack({ tab, current, anim }: { tab: Tab; current: boolean; anim: string }) {
  const nav = useNav()
  const stack = nav.stacks[tab]
  const views = [{ key: 'root', node: ROOTS[tab]() }, ...stack.map((r, i) => ({ key: routeKey(r, i), node: routeView(r) }))]
  return (
    <div class="tab-stack" style={current ? undefined : { display: 'none' }}>
      {views.map((v, i) => {
        const top = i === views.length - 1
        const cls = 'screen' + (top ? (anim === 'push' && i > 0 ? ' push-in' : anim === 'fade' ? ' fade-in' : '') : ' under')
        return <div key={v.key} class={cls} aria-hidden={!top}>{v.node}</div>
      })}
    </div>
  )
}

function MiniBar() {
  const s = useDB((d) => d.active)
  const rest = useDB((d) => d.rest)
  const [, tick] = useState(0)
  // Only tick while a rest is counting down.
  useEffect(() => { if (!rest) return; const i = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(i) }, [!!rest])
  if (!s) return null
  const n = nextSet(s)
  const total = s.exercises.reduce((a, e) => a + e.sets.length, 0)
  const done = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)
  return (
    <button class="mini-bar" onClick={() => openWorkout(true)}>
      <div class="mini-ring" style={{ background: `conic-gradient(var(--accent) ${total ? (done / total) * 360 : 0}deg, rgba(255,255,255,.12) 0)` }}>
        <div>{rest ? <Timer /> : <Dumbbell />}</div>
      </div>
      <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <div class="ellipsis" style={{ fontWeight: 750, fontSize: 16 }}>{s.name}</div>
        <div class="ellipsis sub" style={{ fontSize: 13.5, fontWeight: 600 }}>
          {rest ? <>Rest <span class="num" style={{ color: 'var(--accent2)' }}>{fmtClock(Math.ceil(Math.max(0, rest.endsAt - Date.now()) / 1000))}</span></> : n ? `Next: ${n.entry.name}` : 'All sets done'}
        </div>
      </div>
      <div class="pill-btn accent" style={{ height: 40 }}><ChevronUp />Open</div>
    </button>
  )
}

export function App() {
  const nav = useNav()
  const active = useDB((d) => !!d.active)
  const root = useRef<HTMLDivElement>(null)
  // A fresh screen starts at the top.
  useEffect(() => { if (nav.anim === 'push') root.current?.querySelector('.tab-stack:not([style]) .screen:last-child')?.scrollTo(0, 0) }, [nav.stacks])
  return (
    <div ref={root} class={'app' + (active && !nav.workoutOpen ? ' has-mini' : '')}>
      {TABS.map((t) => <TabStack key={t.id} tab={t.id} current={nav.tab === t.id} anim={nav.anim} />)}
      {active && !nav.workoutOpen && <MiniBar />}
      <nav class="tabbar" aria-label="Main">
        {TABS.map((t) => (
          <button key={t.id} class={'tab' + (nav.tab === t.id ? ' on' : '')} aria-current={nav.tab === t.id} onClick={() => setTab(t.id)}>
            {t.icon({})}<span>{t.name}</span>
          </button>
        ))}
      </nav>
      {nav.workoutOpen && active && <Workout />}
      {nav.summary && <Summary id={nav.summary} />}
      <Layers />
      <RestWatcher />
      <WakeKeeper />
    </div>
  )
}
