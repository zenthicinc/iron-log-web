// Plan share codes: the plan as compact JSON, compressed and written in URL-safe base64.
import type { Exercise, Plan, PlanItem } from '../types'
import { uid } from './util'

const PREFIX = 'IRON1-'
type Packed = { n: string; f: string; i: (string | number)[][]; x?: Record<string, (string | number | string[])[]> }

async function deflate(bytes: Uint8Array) {
  const cs = new CompressionStream('deflate-raw')
  const buf = await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(cs)).arrayBuffer()
  return new Uint8Array(buf)
}
async function inflate(bytes: Uint8Array) {
  const ds = new DecompressionStream('deflate-raw')
  const buf = await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(ds)).arrayBuffer()
  return new Uint8Array(buf)
}
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0))

export async function planToCode(p: Plan, exs: Map<string, Exercise>) {
  const x: Packed['x'] = {}
  const i = p.items.map((it) => {
    const ex = exs.get(it.exId)
    if (ex?.custom) x[it.exId] = [ex.name, ex.equipment, ex.primary, ex.secondary, ex.tracking, ex.perSide ? 1 : 0, ex.cues]
    return [it.exId, it.sets, it.repMin, it.repMax, it.kg, it.rest, it.seconds, it.meters, it.note]
  })
  const packed: Packed = { n: p.name, f: p.focus, i }
  if (Object.keys(x).length) packed.x = x
  return PREFIX + b64u(await deflate(new TextEncoder().encode(JSON.stringify(packed))))
}

export interface Decoded { plan: Plan; newExercises: Exercise[]; missing: number }
export async function codeToPlan(code: string, exs: Map<string, Exercise>): Promise<Decoded> {
  const raw = code.trim().replace(/\s+/g, '')
  const at = raw.indexOf(PREFIX)
  if (at < 0) throw new Error('That is not an Iron Log plan code.')
  let packed: Packed
  try { packed = JSON.parse(new TextDecoder().decode(await inflate(unb64u(raw.slice(at + PREFIX.length))))) }
  catch { throw new Error('This code looks broken. Copy it again and paste the whole thing.') }
  if (!packed || typeof packed.n !== 'string' || !Array.isArray(packed.i)) throw new Error('This code looks broken.')
  const newExercises: Exercise[] = []
  const idMap = new Map<string, string>()
  for (const [id, v] of Object.entries(packed.x ?? {})) {
    // Reuse a custom exercise with the same name if this phone already has one.
    const name = String(v[0]).slice(0, 60)
    const same = [...exs.values()].find((e) => e.name.toLowerCase() === name.toLowerCase())
    if (same) { idMap.set(id, same.id); continue }
    const nid = 'c_' + uid()
    idMap.set(id, nid)
    newExercises.push({ id: nid, name, equipment: v[1] as Exercise['equipment'], primary: v[2] as Exercise['primary'],
      secondary: v[3] as Exercise['secondary'], tracking: v[4] as Exercise['tracking'], perSide: !!v[5], cues: String(v[6] ?? '').slice(0, 600), custom: true })
  }
  let missing = 0
  const num = (v: unknown, d: number) => (typeof v === 'number' && isFinite(v) ? v : d)
  const items: PlanItem[] = []
  for (const r of packed.i) {
    const exId = idMap.get(String(r[0])) ?? String(r[0])
    if (!exs.has(exId) && !newExercises.some((e) => e.id === exId)) { missing++; continue }
    items.push({ id: uid(), exId, sets: num(r[1], 3), repMin: num(r[2], 8), repMax: num(r[3], 12), kg: num(r[4], 0),
      rest: num(r[5], 90), seconds: num(r[6], 0), meters: num(r[7], 0), note: String(r[8] ?? '').slice(0, 120) })
  }
  return { plan: { id: uid(), name: packed.n.slice(0, 40) || 'Shared plan', focus: String(packed.f ?? '').slice(0, 60), days: [], daily: false, items }, newExercises, missing }
}
