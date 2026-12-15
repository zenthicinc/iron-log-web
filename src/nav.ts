import { useEffect, useState } from 'preact/hooks'
export type Tab = 'today' | 'plans' | 'library' | 'progress'
export type Route =
  | { name: 'plan'; id: string } | { name: 'exercise'; id: string } | { name: 'session'; id: string }
  | { name: 'settings' } | { name: 'weights' } | { name: 'history' }
interface Nav { tab: Tab; stacks: Record<Tab, Route[]>; workoutOpen: boolean; summary: string | null; anim: 'push' | 'fade' | 'none' }
let nav: Nav = { tab: 'today', stacks: { today: [], plans: [], library: [], progress: [] }, workoutOpen: false, summary: null, anim: 'none' }
const subs = new Set<() => void>()
const set = (p: Partial<Nav>) => { nav = { ...nav, ...p }; subs.forEach((f) => f()) }
export const getNav = () => nav
export function useNav() {
  const [, f] = useState(0)
  useEffect(() => { const l = () => f((n) => n + 1); subs.add(l); return () => { subs.delete(l) } }, [])
  return nav
}
export function setTab(tab: Tab) {
  if (tab === nav.tab) { set({ stacks: { ...nav.stacks, [tab]: [] }, anim: 'fade' }); return }
  set({ tab, anim: 'fade' })
}
export function push(r: Route) { set({ stacks: { ...nav.stacks, [nav.tab]: [...nav.stacks[nav.tab], r] }, anim: 'push' }) }
export function pop() { set({ stacks: { ...nav.stacks, [nav.tab]: nav.stacks[nav.tab].slice(0, -1) }, anim: 'none' }) }
export const openWorkout = (open = true) => set({ workoutOpen: open })
export const showSummary = (id: string | null) => set({ summary: id })
