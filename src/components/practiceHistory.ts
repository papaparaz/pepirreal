import type { Performance } from '../audio/engine'
import { expandForm } from '../lib/chart'
import { transposeKey } from '../lib/chords'

export const stages = ['Learning', 'Comfortable', 'Gig-ready'] as const
export type Stage = typeof stages[number]
interface Totals { seconds: number; choruses: number }
export interface Entry extends Totals {
  id: string
  stage: Stage
  last: number
  tempo: number
  keys: string[]
  days: Record<number, Totals>
}

export function day(time: number) {
  const d = new Date(time)
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000
}

export function decode(raw: string | null): Entry[] {
  if (!raw) return []
  try {
    const entries = JSON.parse(raw)
    const valid = (t: Totals) => Number.isFinite(t?.seconds) && t.seconds >= 0 && Number.isInteger(t.choruses) && t.choruses >= 0
    return entries.filter((e: Entry) => valid(e) && typeof e.id === 'string' && stages.includes(e.stage) &&
      Number.isFinite(e.last) && Number.isFinite(e.tempo) && Array.isArray(e.keys) && e.keys.every(k => typeof k === 'string') &&
      e.days && typeof e.days === 'object' && Object.values(e.days).every(valid))
  } catch {
    return []
  }
}

// Follow the audio clock, not animation frames (which sleep in a background tab).
// A performance grows in place for endless playback; only walk new cues.
export function playback(perf: Performance, songKey: string) {
  const { visuals, measures } = perf
  let index = visuals.findIndex(v => v.order >= 0)
  if (index < 0) return () => null
  const first = visuals[index]
  let cursor = first.time
  let full = !first.loop && first.order === 0
  if (!first.loop && first.chorus > 0) {
    const head = expandForm(measures, { first: true, last: false })
    const middle = expandForm(measures, { first: false, last: false })
    full = first.order === head.length + (first.chorus - 1) * middle.length
  }
  return (elapsed: number) => {
    const keys = new Set<string>()
    let seconds = 0, choruses = 0, tempo = 0
    while (cursor < elapsed && index < visuals.length) {
      const v = visuals[index]
      const next = visuals[index + 1]
      // Stop at the final bar line, before the ringing ending and release tail.
      const end = next?.time ?? v.time + (measures[v.measure].beats - v.beat) * 60 / v.tempo
      const until = Math.min(end, elapsed)
      seconds += until - cursor
      cursor = until
      tempo = v.tempo
      keys.add(transposeKey(songKey || 'C', v.transpose))
      if (cursor < end) break
      if (next?.chorus !== v.chorus) {
        if (full) choruses++
        full = !v.loop
      }
      index++
    }
    return seconds > 0 ? { seconds, choruses, tempo, keys: [...keys] } : null
  }
}

type Change = Stage | NonNullable<ReturnType<ReturnType<typeof playback>>>
export function update(entries: Entry[], id: string, change: Change, now = Date.now()) {
  const e: Entry = entries.find(x => x.id === id) ?? {
    id, stage: 'Learning', last: 0, seconds: 0, choruses: 0, tempo: 0, keys: [], days: {},
  }
  let next: Entry
  if (typeof change === 'string') next = { ...e, stage: change }
  else {
    const today = day(now)
    const days = { ...e.days }
    for (const d of Object.keys(days)) if (+d < today - 6) delete days[+d]
    const add = (t?: Totals) => ({ seconds: (t?.seconds ?? 0) + change.seconds, choruses: (t?.choruses ?? 0) + change.choruses })
    days[today] = add(days[today])
    next = { ...e, ...add(e), days, last: now, tempo: change.tempo, keys: [...new Set([...e.keys, ...change.keys])] }
  }
  return [next, ...entries.filter(x => x.id !== id)].sort((a, b) => b.last - a.last)
}

export function week(entries: Entry[], today: number) {
  let seconds = 0, choruses = 0, tunes = 0
  for (const entry of entries) {
    let played = false
    for (let d = today - 6; d <= today; d++) {
      const totals = entry.days[d]
      if (!totals) continue
      played = true
      seconds += totals.seconds
      choruses += totals.choruses
    }
    if (played) tunes++
  }
  return { seconds, choruses, tunes }
}
