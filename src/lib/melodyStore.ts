// Pepirreal: melodies (MusicXML scores) the user imports for songs. They stay on this device
// (IndexedDB), are never synced or shared, and the engine reads the parsed melody from here.
import { createStore, del, get, set, type UseStore } from 'idb-keyval'
import { useSyncExternalStore } from 'react'
import { keyShift, parseMusicXml, type Melody } from './musicxml'

export interface SavedMelody {
  /** the file's name */
  name: string
  /** the score as MusicXML text */
  xml: string
  /** semitones from the score's key to the chart's key */
  shift: number
  added: number
}

let store: UseStore | null = null
const db = () => (store ??= createStore('pepirreal.melodies', 'scores'))

const saved = new Map<string, SavedMelody | null>()
const parsed = new Map<string, Melody>()
const listeners = new Set<() => void>()
let version = 0
const emit = () => {
  version++
  listeners.forEach((l) => l())
}

/** the melody to play with a song, if one is loaded (call loadMelody first) */
export function melodyFor(songId: string): (Melody & { shift: number }) | null {
  const s = saved.get(songId)
  if (!s) return null
  let m = parsed.get(songId)
  if (!m) {
    try {
      m = parseMusicXml(s.xml)
    } catch {
      return null
    }
    parsed.set(songId, m)
  }
  return { ...m, shift: s.shift }
}

export function savedMelody(songId: string): SavedMelody | null | undefined {
  return saved.get(songId)
}

export async function loadMelody(songId: string): Promise<SavedMelody | null> {
  if (saved.has(songId)) return saved.get(songId) ?? null
  let s: SavedMelody | null = null
  try {
    s = ((await get(songId, db())) as SavedMelody | undefined) ?? null
  } catch {
    s = null
  }
  saved.set(songId, s)
  emit()
  return s
}

export async function saveMelody(songId: string, name: string, xml: string, chartKey: string) {
  const m = parseMusicXml(xml) // throws on a file that is not a usable score
  if (!m.bars.some((b) => b.length)) throw new Error('No notes found in the first part of this score')
  const s: SavedMelody = { name, xml, shift: keyShift(m, chartKey), added: Date.now() }
  await set(songId, s, db())
  saved.set(songId, s)
  parsed.set(songId, m)
  emit()
  return m
}

export async function setMelodyShift(songId: string, shift: number) {
  const s = saved.get(songId)
  if (!s) return
  const next = { ...s, shift }
  await set(songId, next, db())
  saved.set(songId, next)
  emit()
}

export async function removeMelody(songId: string) {
  await del(songId, db())
  saved.set(songId, null)
  parsed.delete(songId)
  emit()
}

/** re-renders when any melody is loaded, added or removed */
export function useMelodies() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => version,
  )
}
