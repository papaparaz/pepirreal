import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { player, type PlaySettings } from '../audio/engine'
import { prettyKey, transposeKey } from '../lib/chords'
import type { Song } from '../lib/ireal'
import { songById, useStore } from '../state/store'
import { flag, ls, owner, useAccount } from '../sync/account'
import { day, decode, playback, stages, update, week, type Entry, type Stage } from './practiceHistory'
import './PracticeLog.css'

// Follow the local library owner, including “sign out and keep on device”.
function scope() {
  return `jazzbook.practice.v1:${owner.get()?.id ?? flag.uid() ?? 'guest'}`
}
const listeners = new Set<() => void>()
function subscribe(fn: () => void) {
  listeners.add(fn)
  window.addEventListener('storage', fn)
  return () => {
    listeners.delete(fn)
    window.removeEventListener('storage', fn)
  }
}
function useScope() {
  useAccount()
  return useSyncExternalStore(subscribe, scope)
}

const cache = new Map<string, { raw: string | null; entries: Entry[]; unsaved: boolean }>()
export function removePractice(uid: string) {
  const key = `jazzbook.practice.v1:${uid}`
  ls.set(key, null)
  cache.delete(key)
  listeners.forEach(fn => fn())
}
function read(key: string) {
  const saved = cache.get(key)
  const raw = ls.get(key)
  if (saved && (saved.unsaved || saved.raw === raw)) return saved
  const value = { raw, entries: decode(raw), unsaved: false }
  cache.set(key, value)
  return value
}
function save(key: string, id: string, change: Parameters<typeof update>[2]) {
  const entries = update(read(key).entries, id, change)
  const raw = JSON.stringify(entries)
  ls.set(key, raw)
  cache.set(key, { raw, entries, unsaved: ls.get(key) !== raw })
  listeners.forEach(fn => fn())
}

// The engine's cues include live practice ramps and random keys, unlike the
// initial settings. Capture the performance before stop() clears player.perf.
export function usePracticeTracking(song: Song | undefined, _settings: PlaySettings): void {
  const id = song?.id
  useEffect(() => {
    if (!id) return
    let active: typeof player.perf = null
    let timer: number | undefined
    let flush = () => {}
    function sync() {
      if (active === player.perf) return
      flush()
      window.clearInterval(timer)
      flush = () => {}
      active = player.perf
      if (!active || !player.ctx || !player.song || player.song.id !== id) return
      const { ctx } = player
      const key = scope()
      const sample = playback(active, player.song.key)
      flush = () => {
        const delta = sample(ctx.currentTime - player.startTime)
        if (delta && scope() === key) save(key, id!, delta)
      }
      timer = window.setInterval(flush, 3000)
    }
    const checkpoint = () => flush()
    const unsubscribe = player.subscribe(sync)
    window.addEventListener('pagehide', checkpoint)
    document.addEventListener('visibilitychange', checkpoint)
    return () => {
      unsubscribe()
      window.clearInterval(timer)
      window.removeEventListener('pagehide', checkpoint)
      document.removeEventListener('visibilitychange', checkpoint)
      flush()
    }
  }, [id])
}

function useLibrary() {
  useStore(s => s.builtin)
  useStore(s => s.user.songs)
  const trash = useStore(s => s.user.trash)
  const deleted = useStore(s => s.user.deleted)
  return useMemo(() => ({ ...trash, ...deleted }), [trash, deleted])
}
export function useRecentPractice(): string[] {
  const key = useScope()
  const trash = useLibrary()
  // Don't rerender Home for every time checkpoint.
  const ids = useSyncExternalStore(subscribe, () => JSON.stringify(read(key).entries
    .filter(e => e.last && !trash[e.id] && songById(e.id)).map(e => e.id)))
  return useMemo(() => JSON.parse(ids), [ids])
}

function duration(seconds: number) {
  const s = Math.floor(seconds)
  if (s < 60) return seconds && !s ? '<1s' : `${s}s`
  return s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m`
}
function suggestion(e: Entry, today: number) {
  if (!e.last) return 'Start with one slow chorus.'
  if (today - day(e.last) >= 7) return `Revisit after ${today - day(e.last)} days. Try the melody from memory.`
  if (!e.choruses) return `Play the whole form at ${Math.max(20, e.tempo - 10)} BPM.`
  if (e.stage === 'Learning' && e.tempo < 395) return `Try one clean chorus at ${e.tempo + 5} BPM.`
  const other = Array.from({ length: 11 }, (_, i) => transposeKey(e.keys[0] || 'C', 5 * (i + 1))).find(k => !e.keys.includes(k))
  if (other) return `Try the melody in ${prettyKey(other)}, a key you haven’t played yet.`
  return 'Play the head and a solo without looking at the chart.'
}

export function PracticeLog({ song, onOpen }: { song?: Song; onOpen: (id: string) => void }) {
  const key = useScope()
  const trash = useLibrary()
  const { entries, unsaved } = useSyncExternalStore(subscribe, () => read(key))
  const today = day(Date.now())
  const totals = week(entries, today)
  const rows = entries.filter(e => !trash[e.id] && songById(e.id))
  const current = rows.find(e => e.id === song?.id)
  const target = current ?? rows.findLast(e => e.stage !== 'Gig-ready' && (!e.last || today - day(e.last) >= 7)) ?? rows[0]
  return <div className="practice-log">
    <div className="pl-heading">Last 7 days</div>
    <div className="pl-week">
      <div><strong>{duration(totals.seconds)}</strong>Practiced</div>
      <div><strong>{totals.choruses}</strong>Choruses</div>
      <div><strong>{totals.tunes}</strong>Tunes</div>
    </div>
    {target && <div className="pl-tip">
      <div><b>Up next · {songById(target.id)?.title}</b><div>{suggestion(target, today)}</div></div>
      <button className="btn primary" onClick={() => onOpen(target.id)}>{target.last ? 'Resume' : 'Open'}</button>
    </div>}
    <div className="pl-heading">Repertoire · {rows.length}</div>
    {song && !current && !trash[song.id] && <div className="pl-row">
      <b>{song.title}</b><button className="btn" onClick={() => save(key, song.id, 'Learning')}>Add to repertoire</button>
    </div>}
    {!rows.length && <p>Play a tune to add it automatically. Only time with the band counts. Loops add time, but not full choruses.</p>}
    {rows.map(e => {
      const title = songById(e.id)!.title
      const ago = today - day(e.last)
      return <div className="pl-row" key={e.id}>
        <button className="pl-song" aria-label={`Open ${title}`} onClick={() => onOpen(e.id)}>
          <b>{title}</b>
          {e.last ? <>
            <span>{ago <= 0 ? 'Today' : ago === 1 ? 'Yesterday' : `${ago} days ago`} · {duration(e.seconds)} · {e.choruses} {e.choruses === 1 ? 'chorus' : 'choruses'}</span>
            <span>Last {e.tempo} BPM · {e.keys.map(prettyKey).join(', ')}</span>
          </> : <span>Not yet practiced</span>}
        </button>
        <select aria-label={`Status for ${title}`} value={e.stage} onChange={event => save(key, e.id, event.target.value as Stage)}>
          {stages.map(s => <option key={s}>{s}</option>)}
        </select>
      </div>
    })}
    <p role="status">{unsaved ? 'Storage unavailable. Changes are only in memory.' : 'Saved on this device only.'}</p>
  </div>
}
