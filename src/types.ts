export type Muscle =
  | 'chest' | 'frontDelts' | 'sideDelts' | 'rearDelts'
  | 'biceps' | 'triceps' | 'forearms'
  | 'abs' | 'obliques' | 'serratus'
  | 'traps' | 'lats' | 'upperBack' | 'lowerBack' | 'neck'
  | 'glutes' | 'abductors' | 'hipFlexors' | 'quads' | 'hamstrings' | 'adductors' | 'calves' | 'shins'

export type Equipment =
  | 'machine' | 'cable' | 'dumbbell' | 'barbell' | 'ezBar' | 'kettlebell' | 'bodyweight' | 'bench'
  | 'band' | 'smith' | 'medicineBall' | 'plate' | 'bag' | 'box' | 'other'

export type Tracking = 'weightReps' | 'reps' | 'time' | 'weightDistance'

export interface Exercise {
  id: string            // built-in key, or "c_..." for custom
  name: string
  equipment: Equipment
  primary: Muscle[]
  secondary: Muscle[]
  cues: string
  tracking: Tracking
  perSide: boolean
  custom?: boolean
  starred?: boolean
}

export interface PlanItem {
  id: string
  exId: string
  sets: number
  repMin: number
  repMax: number
  kg: number
  rest: number          // seconds
  seconds: number       // target for timed sets
  meters: number        // target for carries
  note: string
}

export interface Plan {
  id: string
  name: string
  focus: string
  days: number[]        // 0 Sun ... 6 Sat
  daily: boolean
  items: PlanItem[]
}

export interface SetEntry {
  id: string
  kg: number
  reps: number
  seconds: number
  meters: number
  done: boolean
  doneAt?: number
}

export interface SessionExercise {
  id: string
  exId: string
  name: string
  tracking: Tracking
  perSide: boolean
  rest: number
  repMin: number
  repMax: number
  note: string
  sets: SetEntry[]
}

export interface Session {
  id: string
  planId?: string
  name: string
  start: number
  end?: number
  exercises: SessionExercise[]
}

export interface Weigh { id: string; date: number; kg: number }

export interface Settings {
  unit: 'kg' | 'lb'
  startKg: number
  goalKg: number
  keepAwake: boolean
  sound: boolean
  /** Big one-button workout screen, or the full list of sets. */
  workoutView: 'focus' | 'list'
  /** Today's workout picked by hand, kept only for that day. planId 'rest' means a rest day. */
  swap: { day: number; planId: string } | null
  /** Changes to this week only (start = Monday 00:00). days: weekday to plan ids, skipped: weekdays not to count as missed, rest: days (as 00:00 times) you chose to rest. */
  week: WeekEdit | null
  /** One-time data updates already applied, so they never run twice. */
  done: string[]
}

export interface WeekEdit { start: number; days: Record<number, string[]>; skipped: number[]; rest?: number[] }

export interface Rest { endsAt: number; total: number; label: string; setId?: string }

export interface DB {
  exercises: Exercise[]
  deletedKeys: string[]
  plans: Plan[]
  sessions: Session[]          // finished, newest first
  active: Session | null       // workout in progress
  rest: Rest | null
  weighs: Weigh[]              // newest first
  settings: Settings
  seeded: number
}
