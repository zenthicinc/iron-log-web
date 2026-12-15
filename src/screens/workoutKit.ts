import { useEffect, useState } from 'preact/hooks'
import { getDB, completeSet, nextSet } from '../store'
import { sound, buzz } from '../lib/device'
import { toast } from '../components/ui'
import type { SessionExercise } from '../types'

/** "8 to 12" or "10" */
export const repRange = (e: SessionExercise) => (e.repMin && e.repMax && e.repMin !== e.repMax ? `${e.repMin} to ${e.repMax}` : `${e.repMax || e.repMin}`)

/** A clock that ticks while the component is on screen. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(i) }, [ms])
  return now
}

/** Marks a set done with sound, a buzz and a record toast. */
export function markSetDone(entryId: string, setId: string) {
  buzz(15)
  const hit = completeSet(entryId, setId)
  if (hit) { sound('record'); toast('New record', `${hit.exercise}: ${hit.text}`, 'gold') }
  else if (!nextSet(getDB().active)) sound('done')
  return hit
}
