import { fmtDate, MONTHS } from '../lib/util'

const W = 340
/** Simple line chart. Points are oldest first. */
export function LineChart({ points, height = 170, goal, fmt, goalLabel }:
  { points: { t: number; v: number }[]; height?: number; goal?: number; fmt: (v: number) => string; goalLabel?: string }) {
  if (!points.length) return null
  const padL = 8, padR = 8, padT = 16, padB = 26
  const vals = points.map((p) => p.v).concat(goal !== undefined ? [goal] : [])
  let lo = Math.min(...vals), hi = Math.max(...vals)
  if (hi - lo < 1e-6) { lo -= 1; hi += 1 }
  const span = hi - lo; lo -= span * 0.12; hi += span * 0.12
  const t0 = points[0].t, t1 = points[points.length - 1].t
  const x = (t: number) => (t1 === t0 ? W / 2 : padL + ((t - t0) / (t1 - t0)) * (W - padL - padR))
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (height - padT - padB)
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
  const area = `${d} L${x(t1).toFixed(1)},${height - padB} L${x(t0).toFixed(1)},${height - padB} Z`
  const last = points[points.length - 1]
  const labels = points.length > 1 ? [points[0], points[points.length - 1]] : [points[0]]
  return (
    <svg viewBox={`0 0 ${W} ${height}`} width="100%" style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        <linearGradient id="lg" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#ff5a36" stop-opacity=".35" /><stop offset="1" stop-color="#ff5a36" stop-opacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={padL} x2={W - padR} y1={padT + f * (height - padT - padB)} y2={padT + f * (height - padT - padB)} stroke="rgba(255,255,255,.07)" />)}
      {goal !== undefined && <>
        <line x1={padL} x2={W - padR} y1={y(goal)} y2={y(goal)} stroke="#3ddc84" stroke-width="1.5" stroke-dasharray="5 5" />
        <text x={W - padR} y={y(goal) - 6} text-anchor="end" fill="#3ddc84" font-size="12" font-weight="700">{goalLabel ?? 'Goal'} {fmt(goal)}</text>
      </>}
      {points.length > 1 && <path d={area} fill="url(#lg)" />}
      {points.length > 1 && <path d={d} fill="none" stroke="#ff5a36" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" />}
      {points.length <= 24 && points.map((p) => <circle key={p.t} cx={x(p.t)} cy={y(p.v)} r="3.5" fill="#ff5a36" stroke="#1b1b20" stroke-width="2" />)}
      <circle cx={x(last.t)} cy={y(last.v)} r="6" fill="#ff5a36" stroke="#fff" stroke-width="2.5" />
      {points.length > 1 && <text x={x(points[0].t)} y={y(points[0].v) - 10} fill="#b4b4bd" font-size="12" font-weight="700" text-anchor="start">{fmt(points[0].v)}</text>}
      <text x={x(last.t)} y={goal !== undefined && Math.abs(y(last.v) - y(goal)) < 24 ? y(last.v) + 24 : y(last.v) - 13} fill="#fff" font-size="12.5" font-weight="800" text-anchor={points.length > 1 ? 'end' : 'middle'}>{fmt(last.v)}</text>
      {labels.map((p, i) => (
        <text key={i} x={x(p.t)} y={height - 6} fill="#85858f" font-size="12" font-weight="600" text-anchor={labels.length === 1 ? 'middle' : i ? 'end' : 'start'}>{fmtDate(p.t)}</text>
      ))}
    </svg>
  )
}

export function BarChart({ bars, height = 150 }: { bars: { start: number; count: number }[]; height?: number }) {
  const padB = 24, padT = 18
  const max = Math.max(3, ...bars.map((b) => b.count))
  const bw = W / bars.length
  return (
    <svg viewBox={`0 0 ${W} ${height}`} width="100%" style={{ display: 'block' }}>
      {bars.map((b, i) => {
        const h = (b.count / max) * (height - padB - padT)
        const cur = i === bars.length - 1
        const d = new Date(b.start)
        return (
          <g key={b.start}>
            <rect x={i * bw + bw * 0.2} y={height - padB - Math.max(h, 4)} width={bw * 0.6} height={Math.max(h, 4)} rx="6"
              fill={b.count ? (cur ? '#ff5a36' : 'rgba(255,90,54,.55)') : 'rgba(255,255,255,.08)'} />
            {b.count > 0 && <text x={i * bw + bw / 2} y={height - padB - h - 5} text-anchor="middle" fill="#fff" font-size="12" font-weight="700">{b.count}</text>}
            <text x={i * bw + bw / 2} y={height - 6} text-anchor="middle" fill={cur ? '#fff' : '#85858f'} font-size="11.5" font-weight="600">
              {d.getDate() <= 7 ? MONTHS[d.getMonth()] : d.getDate()}
            </text>
          </g>
        )
      })}
      {bars.every((b) => !b.count) && <text x={W / 2} y={(height - padB) / 2 + 4} text-anchor="middle" fill="#85858f" font-size="14" font-weight="600">No workouts yet</text>}
    </svg>
  )
}
