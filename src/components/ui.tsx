import { useEffect, useRef, useState } from 'preact/hooks'
import type { ComponentChildren, VNode } from 'preact'
import { ChevronLeft, Minus, Plus, X, Trophy, Check, Info } from 'lucide-preact'
import Sortable from 'sortablejs'

/* ---------- global layers: sheets and toasts ---------- */
type SheetSpec = { id: number; node: () => VNode; full?: boolean; closing?: boolean; onClose?: () => void }
let sheets: SheetSpec[] = []
let toasts: { id: number; title: string; text?: string; kind?: 'gold' | 'info'; out?: boolean }[] = []
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
let nid = 1

export function openSheet(node: () => VNode, opts: { full?: boolean; onClose?: () => void } = {}) {
  const id = nid++
  sheets = [...sheets, { id, node, ...opts }]
  emit()
  return id
}
export function closeSheet(id?: number) {
  const target = id ?? sheets[sheets.length - 1]?.id
  const s = sheets.find((x) => x.id === target); if (!s || s.closing) return
  sheets = sheets.map((x) => (x.id === target ? { ...x, closing: true } : x)); emit()
  setTimeout(() => { sheets = sheets.filter((x) => x.id !== target); emit(); s.onClose?.() }, 230)
}
export const closeAllSheets = () => sheets.forEach((s) => closeSheet(s.id))
export function toast(title: string, text?: string, kind?: 'gold' | 'info') {
  const id = nid++
  toasts = [...toasts.slice(-2), { id, title, text, kind }]; emit()
  setTimeout(() => { toasts = toasts.map((t) => (t.id === id ? { ...t, out: true } : t)); emit() }, 2800)
  setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); emit() }, 3100)
}
export function Layers() {
  const [, f] = useState(0)
  useEffect(() => { const l = () => f((n) => n + 1); subs.add(l); return () => { subs.delete(l) } }, [])
  return (
    <>
      {sheets.map((s) => (
        <div key={s.id}>
          <div class={'scrim' + (s.closing ? ' closing' : '')} onClick={() => closeSheet(s.id)} />
          <div class={'sheet' + (s.full ? ' full' : '') + (s.closing ? ' closing' : '')} role="dialog">
            <div class="grab" />
            {s.node()}
          </div>
        </div>
      ))}
      <div class="toasts">
        {toasts.map((t) => (
          <div key={t.id} class={'toast' + (t.kind === 'gold' ? ' gold' : '') + (t.out ? ' out' : '')}>
            <div class="ti">{t.kind === 'gold' ? <Trophy /> : t.kind === 'info' ? <Info /> : <Check />}</div>
            <div><div>{t.title}</div>{t.text && <div class="ts">{t.text}</div>}</div>
          </div>
        ))}
      </div>
    </>
  )
}
/** Re-render a sheet when the data it shows changes. */
export function SheetFrame({ title, onClose, right, children }: { title: string; onClose?: () => void; right?: ComponentChildren; children: ComponentChildren }) {
  return (
    <>
      <div class="sheet-head">
        <div class="nav-title">{title}</div>
        {right}
        <button class="icon-btn" aria-label="Close" onClick={() => (onClose ? onClose() : closeSheet())}><X /></button>
      </div>
      <div class="sheet-body">{children}</div>
    </>
  )
}

export function confirm(opts: { title: string; text?: string; ok: string; danger?: boolean; cancel?: string }): Promise<boolean> {
  return new Promise((resolve) => {
    let done = false
    const finish = (v: boolean) => { if (!done) { done = true; resolve(v) } }
    const id = openSheet(() => (
      <SheetFrame title={opts.title} onClose={() => { finish(false); closeSheet(id) }}>
        {opts.text && <p class="dialog-text">{opts.text}</p>}
        <div class="dialog-actions">
          <button class={'btn ' + (opts.danger ? 'danger' : 'primary')} onClick={() => { finish(true); closeSheet(id) }}>{opts.ok}</button>
          <button class="btn secondary" onClick={() => { finish(false); closeSheet(id) }}>{opts.cancel ?? 'Cancel'}</button>
        </div>
      </SheetFrame>
    ), { onClose: () => finish(false) })
  })
}

/* ---------- small controls ---------- */
export function Back({ label = 'Back', onClick }: { label?: string; onClick: () => void }) {
  return <button class="back" onClick={onClick}><ChevronLeft />{label}</button>
}
export function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return <button role="switch" aria-checked={on} class={'switch' + (on ? ' on' : '')} onClick={() => onChange(!on)} />
}
export function Seg<T extends string>({ value, options, onChange }: { value: T; options: { id: T; name: string }[]; onChange: (v: T) => void }) {
  return <div class="seg">{options.map((o) => <button key={o.id} class={o.id === value ? 'on' : ''} onClick={() => onChange(o.id)}>{o.name}</button>)}</div>
}

/** Press and hold repeats, so big jumps are quick. */
export function useRepeat(fn: () => void) {
  const t = useRef<number>(0); const i = useRef<number>(0)
  // Each repeat uses the newest value, so holding keeps counting instead of repeating one step.
  const cur = useRef(fn); cur.current = fn
  const stop = () => { clearTimeout(t.current); clearInterval(i.current) }
  useEffect(() => stop, [])
  return {
    onPointerDown: (e: PointerEvent) => {
      e.preventDefault(); stop(); cur.current()
      t.current = window.setTimeout(() => { i.current = window.setInterval(() => cur.current(), 90) }, 420)
    },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
    onContextMenu: (e: Event) => e.preventDefault(),
  }
}
export function Stepper({ value, unit, onDec, onInc, onType, decimals = 1 }:
  { value: number; unit: string; onDec: () => void; onInc: () => void; onType?: (v: number) => void; decimals?: number }) {
  const dec = useRepeat(onDec), inc = useRepeat(onInc)
  const shown = Math.round(value * 10 ** decimals) / 10 ** decimals
  const ask = () => {
    if (!onType) return
    openNumberPad(unit, shown, decimals > 0, onType)
  }
  return (
    <div class="stepper">
      <button class="val num" onClick={ask} aria-label={`Type ${unit}`}>{shown.toLocaleString('en-US')}</button>
      <div class="unit">{unit}</div>
      <div class="ctl">
        <button aria-label={`Less ${unit}`} {...dec}><Minus /></button>
        <button aria-label={`More ${unit}`} {...inc}><Plus /></button>
      </div>
    </div>
  )
}
export function MiniStep({ value, label, onDec, onInc }: { value: string; label?: string; onDec: () => void; onInc: () => void }) {
  const dec = useRepeat(onDec), inc = useRepeat(onInc)
  return (
    <div class="mini-step">
      {label && <div style={{ flex: 1, fontWeight: 650, fontSize: 16 }}>{label}</div>}
      <button aria-label="Less" {...dec}><Minus /></button>
      <div class="v">{value}</div>
      <button aria-label="More" {...inc}><Plus /></button>
    </div>
  )
}

/* ---------- number pad sheet ---------- */
export function openNumberPad(title: string, start: number, decimal: boolean, onDone: (v: number) => void) {
  let text = ''
  const id = openSheet(() => <NumberPad />)
  function NumberPad() {
    const [v, setV] = useState(text)
    const press = (k: string) => {
      let n = v
      if (k === 'del') n = v.slice(0, -1)
      else if (k === '.') { if (decimal && !v.includes('.')) n = (v || '0') + '.' }
      else if (v.replace('.', '').length < 6) n = v === '0' ? k : v + k
      text = n; setV(n)
    }
    const ok = () => { const num = parseFloat(v); if (!isNaN(num)) onDone(num); closeSheet(id) }
    return (
      <SheetFrame title={title[0].toUpperCase() + title.slice(1)}>
        <div class="num" style={{ fontSize: 52, fontWeight: 750, textAlign: 'center', padding: '6px 0 16px', color: v ? '#fff' : 'var(--muted)' }}>{v || start.toLocaleString('en-US')}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', decimal ? '.' : '', '0', 'del'].map((k) => (
            k === '' ? <div key="x" /> :
            <button key={k} class="btn secondary num" style={{ height: 60, fontSize: 26 }} onClick={() => press(k)}>{k === 'del' ? <ChevronLeft /> : k}</button>
          ))}
        </div>
        <div class="spacer-v" />
        <button class="btn primary" onClick={ok}>Done</button>
      </SheetFrame>
    )
  }
}

/* ---------- drag to reorder ---------- */
export function useSortable(ref: { current: HTMLElement | null }, onMove: (from: number, to: number) => void, enabled = true) {
  const cb = useRef(onMove); cb.current = onMove
  useEffect(() => {
    if (!ref.current || !enabled) return
    const s = Sortable.create(ref.current, {
      handle: '.handle', animation: 180, delay: 0, forceFallback: true, fallbackTolerance: 3,
      onEnd: (e) => {
        if (e.oldIndex == null || e.newIndex == null || e.oldIndex === e.newIndex) return
        // Put the node back so Preact stays in charge of the DOM, then update the data.
        const parent = e.from, item = e.item
        parent.removeChild(item)
        parent.insertBefore(item, parent.children[e.oldIndex] ?? null)
        cb.current(e.oldIndex, e.newIndex)
      },
    })
    return () => s.destroy()
  }, [ref.current, enabled])
}
