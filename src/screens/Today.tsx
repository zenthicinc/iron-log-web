import { useEffect, useState } from 'preact/hooks'
import { Settings, Play, Check, Scale, ChevronRight, Flame, Dumbbell, Moon, ArrowLeftRight, CalendarX, Undo2, CalendarClock, CalendarMinus, CalendarCheck, CalendarOff, RotateCcw } from 'lucide-preact'
import { useDB, startWorkout, getDB, todaysPlans, swapToday, missedThisWeek, plansOn, isSkipped, weekEdit, moveWeekPlan, dropExtraPlan, applyCatchUp, skipMissed, resetWeek, weekChanged, missedWeekdays, type CatchUp } from '../store'
import { push, openWorkout } from '../nav'
import { BodyPair, Thumb } from '../components/Body'
import { WEEKDAYS, WEEKDAYS_LONG, MONTHS, startOfDay, startOfWeek, DAY, fmtDay, fmtDuration, plural } from '../lib/util'
import { planMinutes, sessionStats } from '../lib/stats'
import { confirm, openSheet, closeSheet, SheetFrame, toast } from '../components/ui'
import { openLogWeight } from './Progress'
import type { Muscle, Plan } from '../types'

export function planMuscles(p: Plan, exs: Map<string, { primary: Muscle[]; secondary: Muscle[] }>) {
  const pr = new Set<Muscle>(), se = new Set<Muscle>()
  for (const it of p.items) { const e = exs.get(it.exId); if (!e) continue; e.primary.forEach((m) => pr.add(m)); e.secondary.forEach((m) => se.add(m)) }
  return { primary: [...pr], secondary: [...se].filter((m) => !pr.has(m)) }
}

export async function startPlan(planId?: string) {
  if (getDB().active) {
    const ok = await confirm({ title: 'Start a new workout?', text: 'You have a workout going. Starting a new one throws that one away.', ok: 'Start new workout', danger: true })
    if (!ok) return
  }
  startWorkout(planId); openWorkout(true)
}

/** Redraws when the date changes, for example when you open the app the next morning. */
function useToday() {
  const [, setKey] = useState(new Date().toDateString())
  useEffect(() => {
    const check = () => setKey(new Date().toDateString())
    const i = setInterval(check, 60000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', check) }
  }, [])
}

export function Today() {
  useToday()
  const plans = useDB((d) => d.plans)
  const exercises = useDB((d) => d.exercises)
  const sessions = useDB((d) => d.sessions)
  const active = useDB((d) => d.active)
  const weighs = useDB((d) => d.weighs)
  const exMap = new Map(exercises.map((e) => [e.id, e]))
  const now = new Date(), day = now.getDay()
  useDB((d) => d.settings) // redraw when today's workout or the week is changed
  const edit = weekEdit()
  const { plans: todays, swapped, planned } = todaysPlans()
  const missed = missedThisWeek()
  const missedDays = missedWeekdays()
  const daily = plans.filter((p) => p.daily)
  const today0 = startOfDay(Date.now())
  const doneToday = (id: string) => sessions.some((s) => s.planId === id && s.start >= today0)
  const hour = now.getHours()
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const lastWeigh = weighs[0]
  const needWeigh = !lastWeigh || Date.now() - lastWeigh.date > 30 * DAY
  const wk = startOfWeek(Date.now())

  return (
    <>
      <div class="topbar">
        <div class="label">{WEEKDAYS_LONG[day]}, {MONTHS[now.getMonth()]} {now.getDate()}</div>
        <button class="icon-btn" aria-label="Settings" onClick={() => push({ name: 'settings' })}><Settings /></button>
      </div>
      <div class="big-title">{hello}</div>


      {missed.length > 0 && (
        <div class="card row missed-card" style={{ marginBottom: 14 }}>
          <div class="icon-btn" style={{ color: 'var(--accent2)' }}><CalendarX /></div>
          <div class="grow">
            <div class="t">You missed {missed[0].plan.name}</div>
            <div class="s">It was on {WEEKDAYS_LONG[missed[0].day]}.{missed.length > 1 ? ` ${missed.length - 1} more missed.` : ''}</div>
          </div>
          <button class="pill-btn accent" onClick={() => openCatchUp(missed[0].plan.id, missed[0].day)}>Catch up</button>
        </div>
      )}

      {todays.length === 0 ? (
        <div class="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <div class="icon-btn" style={{ width: 54, height: 54 }}><Moon /></div>
            <div><div style={{ fontSize: 22, fontWeight: 750 }}>Rest day</div><div class="sub" style={{ marginTop: 3, fontSize: 15.5 }}>{swapped ? 'You made today a rest day.' : 'Nothing planned today. Recover and eat well.'}</div></div>
          </div>
          <div class="btn-row" style={{ marginTop: 16, gridTemplateColumns: swapped && planned[0] ? '1fr 1fr' : '1fr' }}>
            {swapped && planned[0] && <button class="btn secondary small" onClick={() => { swapToday(null); toast(`Back to ${planned[0].name}`) }}><Undo2 />Back to {planned[0].name}</button>}
            <button class="btn secondary small" onClick={openSwitch}><ArrowLeftRight />Switch</button>
          </div>
        </div>
      ) : todays.map((p) => {
        const m = planMuscles(p, exMap); const done = doneToday(p.id)
        return (
          <div key={p.id} class="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 14 }}>
            <div class="today-hero">
              <BodyPair primary={m.primary} secondary={m.secondary} />
            </div>
            <div style={{ padding: '6px 18px 18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span class="badge">{swapped ? 'Switched' : edit?.days[day] ? 'Moved here' : 'Today'}</span>{done && <span class="badge green">Done</span>}
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 8, letterSpacing: '-.01em' }}>{p.name}</div>
              <div class="sub" style={{ fontSize: 16, marginTop: 3 }}>{p.focus}</div>
              {swapped && planned[0] && planned[0].id !== p.id && <div class="muted" style={{ fontSize: 14.5, marginTop: 4, fontWeight: 600 }}>Instead of {planned[0].name}</div>}
              <div class="muted" style={{ fontSize: 15, marginTop: 6, fontWeight: 600 }}>{plural(p.items.length, 'exercise')} · about {planMinutes(p.items)} min</div>
              <div class="spacer-v" />
              {active?.planId === p.id
                ? <button class="btn primary big-start" onClick={() => openWorkout(true)}><Play />Back to workout</button>
                : <button class="btn primary big-start" onClick={() => startPlan(p.id)}><Play />{done ? 'Train again' : 'Start workout'}</button>}
              <div class="btn-row" style={{ marginTop: 10 }}>
                <button class="btn secondary small" onClick={openSwitch}><ArrowLeftRight />Switch</button>
                <button class="btn secondary small" onClick={() => push({ name: 'plan', id: p.id })}>See plan</button>
              </div>
            </div>
          </div>
        )
      })}

      {daily.map((p) => {
        const m = planMuscles(p, exMap); const done = doneToday(p.id)
        return (
          <div key={p.id} class="card row" style={{ padding: '14px 14px 14px 16px', marginBottom: 14 }}>
            <Thumb primary={m.primary} secondary={m.secondary} pair />
            <div class="grow">
              <div class="t">{p.name}</div>
              <div class="s">{done ? 'Done today' : p.items.map((i) => exMap.get(i.exId)?.name).filter(Boolean).join(' and ')}</div>
            </div>
            {done ? <div class="icon-btn" style={{ color: 'var(--green)' }}><Check /></div>
              : <button class="pill-btn accent" onClick={() => startPlan(p.id)}><Play />Start</button>}
          </div>
        )
      })}

      {todays.length === 0 && <OtherPlans />}

      {needWeigh && (
        <div class="card row" style={{ marginBottom: 14 }}>
          <div class="icon-btn" style={{ color: 'var(--accent2)' }}><Scale /></div>
          <div class="grow"><div class="t">Time to weigh in</div><div class="s">{lastWeigh ? 'It has been a month since your last weigh-in.' : 'Log your weight once a month to track your goal.'}</div></div>
          <button class="pill-btn" onClick={() => openLogWeight()}>Log</button>
        </div>
      )}

      <div class="section">
        <div class="section-head">
          <div class="section-title">This week</div>
          {weekChanged() && <button class="section-link" onClick={() => { resetWeek(); toast('Week is back to your plan') }}>Undo changes</button>}
        </div>
        <div class="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4, padding: '14px 8px' }}>
          {[1, 2, 3, 4, 5, 6, 0].map((d, i) => {
            const t = wk + i * DAY
            const trained = sessions.some((s) => s.start >= t && s.start < t + DAY && !plans.find((p) => p.id === s.planId)?.daily)
            const isToday = d === day
            const pl = isToday ? (todays[0] ?? (swapped ? undefined : plansOn(d)[0])) : plansOn(d)[0]
            const wasMissed = missedDays.has(d)
            const skipped = !trained && !isToday && isSkipped(d)
            return (
              <div key={d} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: isToday ? 'var(--accent)' : 'var(--sub)' }}>{WEEKDAYS[d]}</div>
                <div style={{ width: 38, height: 38, margin: '7px auto 6px', borderRadius: 19, display: 'grid', placeItems: 'center',
                  background: trained ? 'var(--accent)' : isToday ? 'rgba(255,90,54,.14)' : 'var(--raised)',
                  border: isToday && !trained ? '1.5px solid rgba(255,90,54,.7)' : wasMissed ? '1.5px dashed rgba(255,154,107,.6)' : '1px solid rgba(255,255,255,.08)' }}>
                  {trained ? <Check style={{ width: 19, height: 19 }} /> : <span class="num" style={{ fontSize: 15, fontWeight: 700 }}>{new Date(t).getDate()}</span>}
                </div>
                <div class="ellipsis" style={{ fontSize: 11, fontWeight: 600, color: wasMissed ? 'var(--accent2)' : edit?.days[d] && !trained ? 'var(--text)' : 'var(--muted)' }}>{wasMissed ? 'Missed' : skipped ? 'Skipped' : pl ? pl.name.split(/[ ,]/)[0] : 'Rest'}</div>
              </div>
            )
          })}
        </div>
      </div>

      <div class="section">
        <div class="section-head">
          <div class="section-title">Recent workouts</div>
          {sessions.length > 3 && <button class="section-link" onClick={() => push({ name: 'history' })}>See all</button>}
        </div>
        {sessions.length === 0 ? (
          <div class="card empty"><Dumbbell /><div>Your finished workouts show up here.</div></div>
        ) : (
          <div class="list">
            {sessions.slice(0, 3).map((s) => {
              const st = sessionStats(s)
              return (
                <button key={s.id} class="row tap" onClick={() => push({ name: 'session', id: s.id })}>
                  <div class="icon-btn" style={{ color: 'var(--accent)' }}><Flame /></div>
                  <div class="grow"><div class="t ellipsis">{s.name}</div><div class="s">{fmtDay(s.start)} · {fmtDuration(st.duration)} · {plural(st.sets, 'set')}</div></div>
                  <ChevronRight class="chev" />
                </button>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
}


/** Pick a different workout for today, for example a day you missed. */
export function openSwitch() {
  const id = openSheet(() => <SwitchSheet />)
  function SwitchSheet() {
    const plans = useDB((d) => d.plans).filter((p) => !p.daily)
    const exercises = useDB((d) => d.exercises)
    useDB((d) => d.settings)
    const exMap = new Map(exercises.map((e) => [e.id, e]))
    const { plans: cur, swapped, planned } = todaysPlans()
    const missed = missedThisWeek()
    const missedIds = new Set(missed.map((m) => m.plan.id))
    const pick = (planId: string | null, name: string) => { swapToday(planId); closeSheet(id); toast(planId === 'rest' ? 'Today is now a rest day' : `Today is now ${name}`) }
    const Row = ({ p, note }: { p: Plan; note: string }) => {
      const m = planMuscles(p, exMap); const on = cur.some((x) => x.id === p.id)
      return (
        <button class={'row tap' + (on ? ' picked' : '')} onClick={() => (planned.some((x) => x.id === p.id) && planned.length === 1 ? pick(null, p.name) : pick(p.id, p.name))}>
          <Thumb primary={m.primary} secondary={m.secondary} pair />
          <div class="grow"><div class="t">{p.name}</div><div class="s">{note}</div></div>
          <div class={'tick' + (on ? ' on' : '')}>{on && <Check />}</div>
        </button>
      )
    }
    return (
      <SheetFrame title="Today's workout">
        <div class="sub" style={{ fontSize: 15.5, margin: '0 2px 14px', lineHeight: 1.4 }}>Feel like something else? Pick what you train today. The rest of your week stays the same.</div>
        {missed.length > 0 && <>
          <div class="label" style={{ margin: '0 4px 8px', color: 'var(--accent2)' }}>Missed this week</div>
          <div class="list" style={{ marginBottom: 18 }}>
            {missed.map((m) => {
              const mm = planMuscles(m.plan, exMap)
              return (
                <button key={m.plan.id} class="row tap" onClick={() => { closeSheet(id); openCatchUp(m.plan.id, m.day) }}>
                  <Thumb primary={mm.primary} secondary={mm.secondary} pair />
                  <div class="grow"><div class="t">{m.plan.name}</div><div class="s">Missed on {WEEKDAYS_LONG[m.day]}</div></div>
                  <ChevronRight class="chev" />
                </button>
              )
            })}
          </div>
        </>}
        <div class="label" style={{ margin: '0 4px 8px' }}>All workouts</div>
        <div class="list">
          {plans.filter((p) => !missedIds.has(p.id)).map((p) => (
            <Row key={p.id} p={p} note={planned.some((x) => x.id === p.id) ? 'Planned for today' : `${plural(p.items.length, 'exercise')} · about ${planMinutes(p.items)} min`} />
          ))}
          <button class={'row tap' + (swapped && !cur.length ? ' picked' : '')} onClick={() => pick('rest', '')}>
            <div class="thumb" style={{ display: 'grid', placeItems: 'center', color: 'var(--sub)' }}><Moon /></div>
            <div class="grow"><div class="t">Rest day</div><div class="s">No workout today</div></div>
            <div class={'tick' + (swapped && !cur.length ? ' on' : '')}>{swapped && !cur.length && <Check />}</div>
          </button>
        </div>
        {swapped && planned[0] && <button class="btn secondary" style={{ marginTop: 16 }} onClick={() => pick(null, planned[0].name)}><Undo2 />Back to {planned[0].name}</button>}
        {weekChanged() && <button class="btn secondary" style={{ marginTop: 10 }} onClick={() => { resetWeek(); closeSheet(id); toast('Week is back to your plan') }}><RotateCcw />Undo week changes</button>}
      </SheetFrame>
    )
  }
}

/** A missed workout: do it today, move the week, drop the extra day or skip it. */
export function openCatchUp(planId: string, missedDay: number) {
  const id = openSheet(() => <CatchUpSheet />)
  function CatchUpSheet() {
    useDB((d) => d.settings)
    const plan = getDB().plans.find((p) => p.id === planId)
    if (!plan) return <SheetFrame title="Catch up"><div class="sub">This workout no longer exists.</div></SheetFrame>
    const todayPlan = todaysPlans().plans[0]
    const move = moveWeekPlan(plan), drop = dropExtraPlan(plan)
    const when = (c: CatchUp) => (c.firstDay === new Date().getDay() ? 'today' : 'tomorrow')
    const lastName = (c: CatchUp) => c.dropped ? `${c.dropped.name} on ${WEEKDAYS_LONG[c.droppedDay]} is dropped this week.` : 'Nothing is dropped.'
    const done = (msg: string) => { closeSheet(id); toast(msg) }
    const Opt = ({ icon, title, text, onClick, main }: { icon: any; title: string; text: string; onClick: () => void; main?: boolean }) => (
      <button class={'choice' + (main ? ' main' : '')} onClick={onClick}>
        <div class="choice-ic">{icon}</div>
        <div class="grow"><div class="t">{title}</div><div class="s">{text}</div></div>
        <ChevronRight class="chev" />
      </button>
    )
    return (
      <SheetFrame title={`You missed ${plan.name}`}>
        <div class="sub" style={{ fontSize: 15.5, margin: '0 2px 16px', lineHeight: 1.4 }}>It was on {WEEKDAYS_LONG[missedDay]}. Pick how to catch up.</div>
        <div class="choices">
          {move && <Opt main icon={<CalendarClock />} title="Move my week"
            text={`${plan.name} ${when(move)}, and every day after moves one day later. ${lastName(move)}`}
            onClick={() => { applyCatchUp(move, plan.id); done(`Week moved. ${plan.name} is ${when(move)}`) }} />}
          {drop && drop.dropped && <Opt icon={<CalendarMinus />} title={`Drop ${drop.dropped.name} day`}
            text={`${plan.name} ${when(drop)}. The days up to ${WEEKDAYS_LONG[drop.droppedDay]} move one day later, and ${drop.dropped.name} is dropped this week.`}
            onClick={() => { applyCatchUp(drop, plan.id); done(`${drop.dropped!.name} dropped. ${plan.name} is ${when(drop)}`) }} />}
          <Opt icon={<CalendarCheck />} title="Just today"
            text={todayPlan && todayPlan.id !== plan.id ? `${plan.name} today instead of ${todayPlan.name}. The rest of the week stays the same.` : `${plan.name} today. The rest of the week stays the same.`}
            onClick={() => { swapToday(plan.id); done(`Today is now ${plan.name}`) }} />
          <Opt icon={<CalendarOff />} title="Skip it"
            text={`Leave ${plan.name} this week. It stops showing as missed.`}
            onClick={() => { skipMissed(plan.id); done(`${plan.name} skipped this week`) }} />
        </div>
      </SheetFrame>
    )
  }
}

function OtherPlans() {
  const plans = useDB((d) => d.plans).filter((p) => !p.daily)
  const exercises = useDB((d) => d.exercises)
  const exMap = new Map(exercises.map((e) => [e.id, e]))
  if (!plans.length) return null
  return (
    <div class="section" style={{ marginTop: 18 }}>
      <div class="section-head"><div class="section-title">Train anyway</div></div>
      <div class="list">
        {plans.map((p) => {
          const m = planMuscles(p, exMap)
          return (
            <div key={p.id} class="row">
              <Thumb primary={m.primary} secondary={m.secondary} pair />
              <div class="grow"><div class="t">{p.name}</div><div class="s">{plural(p.items.length, 'exercise')} · about {planMinutes(p.items)} min</div></div>
              <button class="pill-btn accent" onClick={() => startPlan(p.id)}><Play />Start</button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
