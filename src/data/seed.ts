import catalog from './catalog.json'
import type { Exercise, Plan, PlanItem } from '../types'
import { uid } from '../lib/util'

export const CATALOG: Exercise[] = (catalog as any[]).map((c) => ({
  id: c.key, name: c.name, equipment: c.equipment, primary: c.primary, secondary: c.secondary,
  cues: c.cues, tracking: c.tracking, perSide: c.perSide,
}))

type Row = [key: string, sets: number, repMin: number, repMax: number, kg?: number, rest?: number, opts?: { s?: number; m?: number; note?: string }]
const item = ([exId, sets, repMin, repMax, kg = 0, rest = 90, o = {}]: Row): PlanItem => ({
  id: uid(), exId, sets, repMin, repMax, kg, rest, seconds: o.s ?? 0, meters: o.m ?? 0, note: o.note ?? '',
})

const PUSH: Row[] = [
  ['incline_chest_press_machine', 3, 8, 12, 50, 120],
  ['chest_fly_machine', 3, 10, 15, 30],
  ['shoulder_press_machine', 3, 8, 12, 20, 120],
  ['lateral_raise_machine', 3, 12, 15, 30, 75],
  ['tricep_pushdown', 3, 10, 12, 30, 75],
  ['overhead_tricep_extension', 2, 10, 12, 30, 75],
]
const PULL: Row[] = [
  ['lat_pulldown', 3, 8, 12, 30, 120],
  ['seated_row_machine', 3, 8, 12, 20, 120],
  ['rear_delt_fly_machine', 3, 12, 15, 20, 75],
  ['shrugs', 2, 12, 15, 0, 75],
  ['incline_db_curl', 2, 10, 12, 5, 75, { note: 'Weight is per dumbbell' }],
  ['preacher_curl', 2, 10, 12, 15, 75],
  ['rope_hammer_curl', 2, 10, 12, 20, 75],
]
const LEGS: Row[] = [
  ['leg_press', 3, 10, 12, 40, 120],
  ['lying_leg_curl', 3, 10, 12, 20],
  ['seated_leg_curl', 2, 12, 12],
  ['hip_thrust_machine', 3, 10, 12, 0, 120],
  ['leg_extension', 3, 12, 15, 20],
  ['calf_raises', 3, 12, 15, 0, 60],
]
// Thursday: what the other days miss. Power, heavy abs, lower back, forearms and grip, shins.
const EXTRAS: Row[] = [
  ['med_ball_rotational_throw', 3, 6, 6, 0, 90, { note: '6 each side, throw hard' }],
  ['cable_crunch', 3, 10, 15, 30, 75, { note: 'Go heavy' }],
  ['hanging_leg_raise', 3, 10, 12, 0, 75],
  ['cable_woodchopper', 3, 10, 10, 15, 60, { note: '10 each side' }],
  ['back_extension', 3, 10, 12, 10, 90, { note: 'Hold a plate to your chest' }],
  ['wrist_curl', 3, 15, 15, 10, 60],
  ['reverse_wrist_curl', 3, 15, 15, 5, 60],
  ['farmers_carry', 3, 1, 1, 20, 90, { m: 40, note: 'Weight is per hand' }],
  ['dead_hang', 2, 1, 1, 0, 90, { s: 30, note: 'Hold as long as you can' }],
  ['tibialis_raise', 2, 15, 20, 0, 60],
]
const DAILY: Row[] = [
  ['dragon_flag', 1, 15, 15, 0, 60],
  ['back_extension', 1, 15, 15, 0, 60],
]

export function seedPlans(): Plan[] {
  const p = (name: string, focus: string, days: number[], rows: Row[], daily = false): Plan =>
    ({ id: uid(), name, focus, days, daily, items: rows.map(item) })
  return [
    p('Push', 'Chest, shoulders, triceps', [1, 5], PUSH),
    p('Pull', 'Back, rear delts, biceps', [2, 6], PULL),
    p('Legs', 'Quads, hamstrings, glutes, calves', [3, 0], LEGS),
    p('Core, grip and power', 'Abs, lower back, forearms, power', [4], EXTRAS),
    p('Daily core', 'Dragon flags and back extensions', [0, 1, 2, 3, 4, 5, 6], DAILY, true),
  ]
}
