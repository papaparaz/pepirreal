import { CLICK_SOUNDS } from '../audio/drums'
import { DEFAULT_SETTINGS, INSTRUMENTS, type PlaySettings } from '../audio/engine'
import { STYLES } from '../audio/styles'
import { buildMeasures, parseMusic, timeBeats } from './chart'
import { fnv } from './fnv'
import type { Song } from './ireal'

export interface BandSession {
  songs: Song[]
  name: string
  settings?: PlaySettings
}

const MAX_HASH = 8000
const MAX_BYTES = 64000
const tooLarge = 'Too much music for one link. Share fewer songs or a shorter chart.'

// A synchronous, bounded LZSS stream so even a cold start can read the route
// before rendering. Each flag byte describes eight literals or 12:4 distance/length pairs.
function pack(bytes: Uint8Array) {
  const out: number[] = []
  const last = new Map<number, number>()
  let i = 0
  while (i < bytes.length) {
    const flags = out.push(0) - 1
    for (let bit = 1; bit <= 128 && i < bytes.length; bit *= 2) {
      const key = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]
      const prev = last.get(key)
      last.set(key, i)
      let len = 0
      if (prev !== undefined && i - prev <= 4095) {
        while (len < 18 && bytes[prev + len] === bytes[i + len]) len++
      }
      if (prev !== undefined && len >= 3) {
        out[flags] |= bit
        const pair = ((i - prev) << 4) | (len - 3)
        out.push(pair >> 8, pair & 255)
        i += len
      } else out.push(bytes[i++])
    }
    if (out.length > MAX_HASH) throw new Error(tooLarge)
  }
  return btoa(String.fromCharCode(...out)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function unpack(payload: string) {
  const data = atob(payload.replaceAll('-', '+').replaceAll('_', '/'))
  const bytes = new Uint8Array(MAX_BYTES)
  let n = 0
  let i = 0
  while (i < data.length) {
    const flags = data.charCodeAt(i++)
    for (let bit = 1; bit <= 128 && i < data.length; bit *= 2) {
      if (flags & bit) {
        if (i + 2 > data.length) throw new Error('Incomplete pair')
        const pair = (data.charCodeAt(i++) << 8) | data.charCodeAt(i++)
        const distance = pair >> 4
        const end = n + (pair & 15) + 3
        if (!distance || distance > n || end > MAX_BYTES) throw new Error('Invalid pair')
        for (; n < end; n++) bytes[n] = bytes[n - distance]
      } else {
        if (n >= MAX_BYTES) throw new Error(tooLarge)
        bytes[n++] = data.charCodeAt(i++)
      }
    }
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, n)))
}

function integer(n: number, min: number, max: number) {
  return Number.isInteger(n) && n >= min && n <= max
}
const tempo = (n: number) => n === 0 || integer(n, 20, 400)
const level = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1
const text = (s: string, max = 180) => typeof s === 'string' && s.length <= max && !/\p{Cc}/u.test(s)
const tracks = ['chords', 'pad', 'bass', 'drums', 'melody'] as const

function validSettings(s: PlaySettings, bars: number) {
  if (!s || typeof s !== 'object' || Object.keys(s).some(k => k !== 'loop' && !Object.hasOwn(DEFAULT_SETTINGS, k))) return false
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof PlaySettings)[]) {
    if (typeof s[k] !== typeof DEFAULT_SETTINGS[k]) return false
  }
  if (!s.volumes || !s.instruments || Object.keys(s.volumes).length !== 5 || Object.keys(s.instruments).length !== 5) return false
  for (const t of tracks) {
    const id = s.instruments[t]
    if (!level(s.volumes[t]) || typeof id !== 'string') return false
    if (id && id !== 'off' && !(t === 'drums' ? id === 'kit' : Object.hasOwn(INSTRUMENTS, id) && INSTRUMENTS[id].tracks.includes(t))) return false
  }
  return tempo(s.tempo) && integer(s.repeats, 0, 99) && integer(s.transpose, -12, 12)
    && (!s.style || STYLES.some(x => x.id === s.style)) && [0.5, 1, 2].includes(s.barLength)
    && ['sparse', 'normal', 'busy', 'long'].includes(s.comping) && ['head', 'always', 'off'].includes(s.melody)
    && integer(s.practiceTempo, 0, 20) && integer(s.practiceTempoStep, 1, 20)
    && ['up', 'down', 'updown'].includes(s.practiceTempoMode) && integer(s.practiceTempoUp, 1, 8)
    && integer(s.practiceTranspose, -12, 12) && ['off', '1', '2'].includes(s.countIn)
    && [s.click1, s.click2].every(id => CLICK_SOUNDS.some(sound => sound.id === id))
    && [s.master, s.reverb, s.countInVolume].every(level)
    && (s.loop == null || (Array.isArray(s.loop) && s.loop.length === 2 && s.loop.every(n => integer(n, 0, bars - 1))))
}

export function readBandLink(hash: string, library: Song[] = []): BandSession | null {
  if (hash.length > MAX_HASH) return null
  const match = /^#band=1\.([a-z0-9]{1,7})\.([\w-]+)$/.exec(hash)
  // Detect accidental truncation in messaging apps. All data remains untrusted.
  if (!match || fnv(match[2]) !== match[1]) return null
  try {
    const data = unpack(match[2])
    if (!Array.isArray(data) || data.length !== 3) return null
    const [name, rows, settings] = data
    if (!text(name) || !name.trim() || !Array.isArray(rows) || !rows.length || rows.length > 64) return null
    const songs: Song[] = []
    let bars = 0
    for (let row of rows) {
      if (Array.isArray(row) && row.length === 4) {
        const source = library.find(s => s.id === row[0])
        if (!source) return null
        row = [source.title, source.composer, source.style, source.key, row[1], source.music, source.groove, row[2], row[3]]
      }
      if (!Array.isArray(row) || row.length !== 9) return null
      const [title, composer, style, key, transpose, music, groove, bpm, repeats] = row
      if (![title, composer, style, groove].every(v => text(v)) || !title.trim() || !text(key, 4) || !/^(?:[A-G][b#]?-?)?$/.test(key)
        || !integer(transpose, -12, 12) || !tempo(bpm) || !integer(repeats, 0, 99) || !text(music, 8192)) return null
      const measures = buildMeasures(parseMusic(music))
      bars = measures.length
      if (!bars || bars > 512 || measures.some(m => timeBeats(m.time) <= 0)) return null
      songs.push({ id: `shared-${match[1]}-${songs.length}`, title, composer, style, key, transpose, music, groove, bpm, repeats })
    }
    if (settings === null) return { name, songs }
    // Pepirreal: links made before the melody track get its defaults
    if (settings && typeof settings === 'object') {
      settings.melody ??= DEFAULT_SETTINGS.melody
      if (settings.instruments && typeof settings.instruments === 'object') settings.instruments.melody ??= ''
      if (settings.volumes && typeof settings.volumes === 'object') settings.volumes.melody ??= DEFAULT_SETTINGS.volumes.melody
    }
    if (songs.length !== 1 || !validSettings(settings, bars)) return null
    return { name, songs, settings }
  } catch {
    return null
  }
}

export function bandHash({ name, songs, settings }: BandSession, library: Song[] = []) {
  if (songs.length > 64 || songs.some(s => s.music.length > 8192)) throw new Error(tooLarge)
  // Never include local song IDs, playlist memberships, or account details.
  const rows = songs.map(s => {
    const source = library.find(t => t.id === s.id)
    if (source && source.title === s.title && source.composer === s.composer && source.style === s.style && source.key === s.key && source.music === s.music && source.groove === s.groove) return [s.id,s.transpose,s.bpm,s.repeats]
    return [s.title, s.composer, s.style, s.key, s.transpose, s.music, s.groove, s.bpm, s.repeats]
  })
  const bytes = new TextEncoder().encode(JSON.stringify([name, rows, settings]))
  if (bytes.length > MAX_BYTES) throw new Error(tooLarge)
  const payload = pack(bytes)
  const hash = `#band=1.${fnv(payload)}.${payload}`
  if (hash.length > MAX_HASH) throw new Error(tooLarge)
  if (!readBandLink(hash,library)) throw new Error('Check the chart and playback settings before sharing.')
  return hash
}
