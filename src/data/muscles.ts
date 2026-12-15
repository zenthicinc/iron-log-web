import type { Muscle, Equipment, Tracking } from '../types'

export const MUSCLES: { id: Muscle; name: string; region: Region }[] = [
  { id: 'chest', name: 'Chest', region: 'chest' },
  { id: 'serratus', name: 'Serratus', region: 'chest' },
  { id: 'frontDelts', name: 'Front delts', region: 'shoulders' },
  { id: 'sideDelts', name: 'Side delts', region: 'shoulders' },
  { id: 'rearDelts', name: 'Rear delts', region: 'shoulders' },
  { id: 'biceps', name: 'Biceps', region: 'arms' },
  { id: 'triceps', name: 'Triceps', region: 'arms' },
  { id: 'forearms', name: 'Forearms', region: 'arms' },
  { id: 'abs', name: 'Abs', region: 'core' },
  { id: 'obliques', name: 'Obliques', region: 'core' },
  { id: 'traps', name: 'Traps', region: 'back' },
  { id: 'lats', name: 'Lats', region: 'back' },
  { id: 'upperBack', name: 'Upper back', region: 'back' },
  { id: 'lowerBack', name: 'Lower back', region: 'back' },
  { id: 'neck', name: 'Neck', region: 'back' },
  { id: 'glutes', name: 'Glutes', region: 'legs' },
  { id: 'quads', name: 'Quads', region: 'legs' },
  { id: 'hamstrings', name: 'Hamstrings', region: 'legs' },
  { id: 'adductors', name: 'Adductors', region: 'legs' },
  { id: 'abductors', name: 'Hip abductors', region: 'legs' },
  { id: 'hipFlexors', name: 'Hip flexors', region: 'legs' },
  { id: 'calves', name: 'Calves', region: 'legs' },
  { id: 'shins', name: 'Shins', region: 'legs' },
]
export type Region = 'chest' | 'back' | 'shoulders' | 'arms' | 'core' | 'legs'
export const REGIONS: { id: Region; name: string }[] = [
  { id: 'chest', name: 'Chest' }, { id: 'back', name: 'Back' }, { id: 'shoulders', name: 'Shoulders' },
  { id: 'arms', name: 'Arms' }, { id: 'core', name: 'Core' }, { id: 'legs', name: 'Legs' },
]
const byId = Object.fromEntries(MUSCLES.map((m) => [m.id, m]))
export const muscleName = (m: Muscle) => byId[m]?.name ?? m
export const muscleRegion = (m: Muscle): Region => byId[m]?.region ?? 'core'

export const EQUIPMENT: { id: Equipment; name: string }[] = [
  { id: 'machine', name: 'Machine' }, { id: 'cable', name: 'Cable' }, { id: 'dumbbell', name: 'Dumbbell' },
  { id: 'barbell', name: 'Barbell' }, { id: 'ezBar', name: 'EZ bar' }, { id: 'kettlebell', name: 'Kettlebell' },
  { id: 'bodyweight', name: 'Bodyweight' }, { id: 'bench', name: 'Bench' }, { id: 'band', name: 'Band' },
  { id: 'smith', name: 'Smith machine' }, { id: 'medicineBall', name: 'Medicine ball' }, { id: 'plate', name: 'Weight plate' },
  { id: 'bag', name: 'Heavy bag' }, { id: 'box', name: 'Box' }, { id: 'other', name: 'Other' },
]
export const equipmentName = (e: Equipment) => EQUIPMENT.find((x) => x.id === e)?.name ?? 'Other'

export const TRACKING: { id: Tracking; name: string }[] = [
  { id: 'weightReps', name: 'Weight and reps' }, { id: 'reps', name: 'Reps only' },
  { id: 'time', name: 'Time' }, { id: 'weightDistance', name: 'Weight and distance' },
]
