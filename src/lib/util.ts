export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const DAY = 86400000

export function startOfDay(t: number) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
export function startOfWeek(t: number) { // Monday
  const d = new Date(startOfDay(t)); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return d.getTime()
}
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function fmtDate(t: number, withYear = false) {
  const d = new Date(t)
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${withYear ? ', ' + d.getFullYear() : ''}`
}
export function fmtDay(t: number) {
  const today = startOfDay(Date.now()); const d = startOfDay(t)
  if (d === today) return 'Today'
  if (d === today - DAY) return 'Yesterday'
  const dt = new Date(t)
  return `${WEEKDAYS_LONG[dt.getDay()]}, ${fmtDate(t, dt.getFullYear() !== new Date().getFullYear())}`
}
export function fmtClock(sec: number) {
  sec = Math.max(0, Math.round(sec))
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}
export function fmtDuration(ms: number) {
  const min = Math.max(1, Math.round(ms / 60000))
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60), m = min % 60
  return m && h < 10 ? `${h} h ${m} min` : `${h} h`
}
export function fmtNum(n: number, digits = 1) {
  const r = Math.round(n * 10 ** digits) / 10 ** digits
  return r.toLocaleString('en-US', { maximumFractionDigits: digits })
}
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`
