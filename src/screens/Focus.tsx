import { useEffect, useRef, useState } from 'preact/hooks'
import { Check, Minus, Plus, Play, Square, RotateCcw, ListEnd, ListChecks, SkipForward, Trophy, ChevronDown, TrendingUp } from 'lucide-preact'
import { updateSet, changeRest, skipRest, moveInWorkout, lastSetsFor, exById } from '../store'
import { openWorkout } from '../nav'
import { Figure, bestView } from '../components/Body'
import { openNumberPad, useRepeat, toast } from '../components/ui'
import { sound, unlockAudio, buzz } from '../lib/device'
import { showW, fromShow, stepW, unit, fmtW } from '../lib/units'
import { fmtClock, fmtDuration } from '../lib/util'
import { sessionStats } from '../lib/stats'
import { setText } from './Progress'
import { repRange, useNow, markSetDone } from './workoutKit'
import type { Equipment, Session, SessionExercise, SetEntry } from '../types'

// Gear people queue for, so the toast can say why you'd skip ahead.
const busyKit = new Set<Equipment>(['machine', 'cable', 'smith', 'bench', 'barbell'])

type Next = { entry: SessionExercise; index: number; set: SetEntry }

/**
 * Gym mode: one exercise, one set, huge numbers and one huge button.
 * Built to be used with sweaty hands and a quick glance.
 */
export function Focus({ s, nxt, onList, onFinish }: { s: Session; nxt: Next | null; onList: () => void; onFinish: () => void }) {
  const [flash, setFlash] = useState(0)

  if (!nxt) return (
    <div class="focus">
      <div class="fx-done">
        <div class="fx-trophy"><Trophy /></div>
        <div class="fx-done-t">All sets done</div>
        <div class="fx-done-s">Great work. Save it to see your stats.</div>
        <DoneStats s={s} />
      </div>
      <button class="fx-go green" onClick={onFinish}><Trophy />Finish workout</button>
      <button class="fx-quiet" onClick={onList}><ListChecks />See all sets</button>
    </div>
  )

  const { entry, index, set } = nxt
  const exIndex = s.exercises.findIndex((e) => e.id === entry.id)
  const ex = exById(entry.exId)
  const last = lastSetsFor(entry.exId, s.start)
  const prev = last[index] ?? last[last.length - 1]
  const side = entry.perSide ? ' each side' : ''
  const t = entry.tracking
  const after = upNext(s, entry, index)
  // Hit the top of the rep range on every set last time? Suggest a little more weight.
  const lastBest = last.reduce((m, x) => Math.max(m, x.kg), 0)
  const heavier = t === 'weightReps' && index === 0 && entry.repMax > 0 && last.length > 0 && lastBest > 0
    && last.every((x) => x.reps >= entry.repMax) && set.kg <= lastBest ? stepW(lastBest, 1) : 0

  const done = () => { setFlash(Date.now()); markSetDone(entry.id, set.id) }
  // Only worth moving if something else is still left to do.
  const canLater = exIndex >= 0 && exIndex < s.exercises.length - 1 && s.exercises.some((e) => e.id !== entry.id && e.sets.some((x) => !x.done))
  const later = () => {
    if (!canLater) return
    moveInWorkout(exIndex, s.exercises.length - 1)
    buzz(10); toast(`${entry.name} moved to the end`, busyKit.has(exById(entry.exId)?.equipment ?? 'other') ? 'Do it when the machine is free.' : 'It waits for you at the end.')
  }

  return (
    <div class="focus" key={set.id}>
      {flash > 0 && <div class="fx-flash" key={flash} />}
      <div class="fx-hero">
        {ex && <div class="fx-fig"><Figure view={bestView(ex.primary)} primary={ex.primary} secondary={ex.secondary} /></div>}
        <div class="fx-kicker">Exercise {exIndex + 1} of {s.exercises.length}</div>
        <div class="fx-name">{entry.name}</div>
        <div class="fx-aim">
          <span class="fx-set">Set {index + 1} of {entry.sets.length}</span>
          <span class="fx-goal">{t === 'time' ? `Hold ${fmtClock(set.seconds)}${side}` : t === 'weightDistance' ? `Carry ${set.meters} m` : `${repRange(entry)} reps${side}`}</span>
        </div>
        <div class="fx-dots" aria-label={`Set ${index + 1} of ${entry.sets.length}`}>
          {entry.sets.map((x, i) => <i key={x.id} class={x.done ? 'on' : i === index ? 'now' : ''} />)}
        </div>
        {prev && <div class="fx-last">Last time {setText(entry, prev)}</div>}
      </div>
      {entry.note && <div class="fx-note">{entry.note}</div>}
      {heavier > 0 && (
        <button class="fx-tip" onClick={() => { buzz(10); updateSet(entry.id, set.id, { kg: heavier }); toast(`Going up to ${fmtW(heavier)}`, 'Nice progress.') }}>
          <TrendingUp />
          <span class="grow">You hit {entry.repMax} reps on every set last time. Ready to go heavier?</span>
          <b>{fmtW(heavier)}</b>
        </button>
      )}

      {t === 'time' ? <FocusHold key={set.id} entry={entry} set={set} onDone={done} /> : (
        <>
          <div class={'fx-tiles' + (t === 'reps' ? ' one' : '')}>
            {(t === 'weightReps' || t === 'weightDistance') && (
              <Tile value={showW(set.kg)} unit={unit()} decimals={1}
                onDec={() => updateSet(entry.id, set.id, { kg: stepW(set.kg, -1) })}
                onInc={() => updateSet(entry.id, set.id, { kg: stepW(set.kg, 1) })}
                onType={(v) => updateSet(entry.id, set.id, { kg: Math.max(0, fromShow(v)) })} />
            )}
            {t === 'weightDistance' ? (
              <Tile value={set.meters} unit="meters" decimals={0}
                onDec={() => updateSet(entry.id, set.id, { meters: Math.max(0, set.meters - 5) })}
                onInc={() => updateSet(entry.id, set.id, { meters: set.meters + 5 })}
                onType={(v) => updateSet(entry.id, set.id, { meters: Math.round(Math.max(0, v)) })} />
            ) : (
              <Tile value={set.reps} unit="reps" decimals={0}
                onDec={() => updateSet(entry.id, set.id, { reps: Math.max(0, set.reps - 1) })}
                onInc={() => updateSet(entry.id, set.id, { reps: set.reps + 1 })}
                onType={(v) => updateSet(entry.id, set.id, { reps: Math.round(Math.max(0, v)) })} />
            )}
          </div>
          <div class="fx-spacer" />
          {after && <div class="fx-next">Up next: <b>{after}</b></div>}
          <button class="fx-go" onClick={done}><Check />Done</button>
        </>
      )}

      <div class="fx-quiet-row">
        <button class="fx-quiet" onClick={later} disabled={!canLater}><ListEnd />Do this later</button>
        <button class="fx-quiet" onClick={onList}><ListChecks />All sets</button>
      </div>
      <div class="fx-foot">{doneSets(s)} of {totalSets(s)} sets done</div>
    </div>
  )
}

const totalSets = (s: Session) => s.exercises.reduce((a, e) => a + e.sets.length, 0)
const doneSets = (s: Session) => s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0)

function upNext(s: Session, entry: SessionExercise, index: number) {
  if (index + 1 < entry.sets.length) return `set ${index + 2} of ${entry.name}`
  const i = s.exercises.findIndex((e) => e.id === entry.id)
  for (const e of s.exercises.slice(i + 1)) if (e.sets.some((x) => !x.done)) return e.name
  for (const e of s.exercises.slice(0, i)) if (e.sets.some((x) => !x.done)) return e.name
  return 'finish the workout'
}

/** A big number you can tap to type, with big minus and plus buttons. Hold a button to keep counting. */
function Tile({ value, unit: u, decimals, onDec, onInc, onType }:
  { value: number; unit: string; decimals: number; onDec: () => void; onInc: () => void; onType: (v: number) => void }) {
  const dec = useRepeat(onDec), inc = useRepeat(onInc)
  const shown = Math.round(value * 10 ** decimals) / 10 ** decimals
  return (
    <div class="fx-tile">
      <button class="fx-val num" aria-label={`Type ${u}`} onClick={() => openNumberPad(u, shown, decimals > 0, onType)}>
        {shown.toLocaleString('en-US')}
      </button>
      <div class="fx-unit">{u}</div>
      <div class="fx-ctl">
        <button aria-label={`Less ${u}`} {...dec}><Minus /></button>
        <button aria-label={`More ${u}`} {...inc}><Plus /></button>
      </div>
    </div>
  )
}

/** Timed holds: a big ring, one big Start button. Logs the set by itself when time is up. */
function FocusHold({ entry, set, onDone }: { entry: SessionExercise; set: SetEntry; onDone: () => void }) {
  const [start, setStart] = useState<number | null>(null)
  const now = useNow(200)
  const target = set.seconds
  const held = start ? (now - start) / 1000 : 0
  const left = start ? Math.max(0, target - held) : target
  const fired = useRef(false)
  const finish = (sec: number) => { updateSet(entry.id, set.id, { seconds: Math.max(1, Math.round(sec)) }); setStart(null); onDone() }
  useEffect(() => {
    if (start && left <= 0 && !fired.current) { fired.current = true; finish(target) }
    else if (start && left <= 3.2 && left > 3 && !fired.current) sound('tick')
  })
  const dec = useRepeat(() => updateSet(entry.id, set.id, { seconds: Math.max(5, set.seconds - 5) }))
  const inc = useRepeat(() => updateSet(entry.id, set.id, { seconds: set.seconds + 5 }))
  return (
    <>
      <div class="fx-ring-wrap">
        {!start && <button class="fx-side" aria-label="5 seconds less" {...dec}><Minus /></button>}
        <Ring frac={start ? left / Math.max(1, target) : 1} size={220}>
          <div class="fx-ring-t num">{fmtClock(Math.ceil(left))}</div>
          <div class="fx-ring-s">{start ? 'Hold it' : 'Tap Start'}</div>
        </Ring>
        {!start && <button class="fx-side" aria-label="5 seconds more" {...inc}><Plus /></button>}
      </div>
      <div class="fx-spacer" />
      {!start ? (
        <>
          <button class="fx-go" onClick={() => { unlockAudio(); fired.current = false; setStart(Date.now()) }}><Play />Start</button>
          <button class="fx-quiet" style={{ marginTop: 8 }} onClick={onDone}><Check />Already done, log it</button>
        </>
      ) : (
        <div class="fx-two">
          <button class="fx-go dark" onClick={() => setStart(null)}><RotateCcw />Reset</button>
          <button class="fx-go" onClick={() => { fired.current = true; finish(held) }}><Square />Stop</button>
        </div>
      )}
    </>
  )
}

function Ring({ frac, size, children }: { frac: number; size: number; children: preact.ComponentChildren }) {
  const sw = 14, R = size / 2 - sw, C = 2 * Math.PI * R
  return (
    <div class="fx-ring" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={R} fill="none" stroke="rgba(255,255,255,.09)" stroke-width={sw} />
        <circle cx={size / 2} cy={size / 2} r={R} fill="none" stroke="url(#fxg)" stroke-width={sw} stroke-linecap="round"
          stroke-dasharray={C} stroke-dashoffset={C * (1 - Math.max(0, Math.min(1, frac)))} style={{ transition: 'stroke-dashoffset .5s linear' }} />
        <defs><linearGradient id="fxg"><stop offset="0" stop-color="#ff9a6b" /><stop offset="1" stop-color="#ff5a36" /></linearGradient></defs>
      </svg>
      <div class="fx-ring-in">{children}</div>
    </div>
  )
}

/** Full-screen rest. Big time, big buttons, and what comes next. */
export function RestOverlay({ s, rest, nxt, onPeek, onFinish }: { s: Session; rest: { endsAt: number; total: number; label: string }; nxt: Next | null; onPeek: () => void; onFinish: () => void }) {
  const now = useNow(250)
  const left = Math.max(0, (rest.endsAt - now) / 1000)
  const ex = nxt ? exById(nxt.entry.exId) : undefined
  return (
    <div class="rest-over" onPointerDown={unlockAudio}>
      <div class="ro-top">
        <button class="icon-btn" aria-label="Hide workout" onClick={() => openWorkout(false)}><ChevronDown /></button>
        <div class="ro-title">Rest</div>
        <button class="ro-finish" onClick={onFinish}>Finish</button>
      </div>
      <div class="ro-mid">
        <Ring frac={left / Math.max(1, rest.total)} size={264}>
          <div class="ro-time num">{fmtClock(Math.ceil(left))}</div>
          <div class="fx-ring-s">{left <= 10 ? 'Get ready' : 'Breathe'}</div>
        </Ring>
        <div class="ro-adj">
          <button class="ro-btn" aria-label="Take 15 seconds off" onClick={() => changeRest(-15)}><Minus />15 s</button>
          <button class="ro-btn" aria-label="Add 15 seconds" onClick={() => changeRest(15)}><Plus />15 s</button>
        </div>
      </div>
      {nxt && (
        <button class="ro-next" onClick={onPeek} aria-label="Change the next set">
          {ex && <div class="ro-fig"><Figure view={bestView(ex.primary)} primary={ex.primary} secondary={ex.secondary} /></div>}
          <div style={{ minWidth: 0, flex: 1 }}>
            <div class="fx-kicker">Next up</div>
            <div class="ro-next-t">{nxt.entry.name}</div>
            <div class="ro-next-s">Set {nxt.index + 1} of {nxt.entry.sets.length} · {setText(nxt.entry, nxt.set)}</div>
          </div>
          <div class="ro-edit">Change</div>
        </button>
      )}
      <button class="fx-go" onClick={() => { buzz(10); skipRest() }}><SkipForward />{nxt ? 'Start next set' : 'Skip rest'}</button>
      <div class="ro-foot">{doneSets(s)} of {totalSets(s)} sets done</div>
    </div>
  )
}


/** A slim rest bar shown while you change the next set during rest. */
export function RestStrip({ rest, onOpen }: { rest: { endsAt: number; total: number }; onOpen: () => void }) {
  const now = useNow(250)
  const left = Math.max(0, (rest.endsAt - now) / 1000)
  return (
    <button class="rest-strip" onClick={onOpen}>
      <span class="rs-dot" />
      <span class="rs-t">Resting</span>
      <span class="rs-time num">{fmtClock(Math.ceil(left))}</span>
      <span class="rs-go">Back to rest</span>
      <i style={{ width: `${(left / Math.max(1, rest.total)) * 100}%` }} />
    </button>
  )
}

function DoneStats({ s }: { s: Session }) {
  useNow(1000)
  const st = sessionStats(s)
  return (
    <div class="fx-stats">
      <div><b class="num">{fmtDuration(st.duration)}</b><span>Time</span></div>
      <div><b class="num">{st.sets}</b><span>Sets</span></div>
      {st.volume > 0 ? <div><b class="num">{fmtW(st.volume)}</b><span>Lifted</span></div>
        : st.reps > 0 || st.seconds === 0 ? <div><b class="num">{st.reps}</b><span>Reps</span></div>
        : <div><b class="num">{fmtClock(st.seconds)}</b><span>Held</span></div>}
    </div>
  )
}
