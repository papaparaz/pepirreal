import { buildMeasures, parseMusic, resolvedChords } from './chart'
import { chordLabel, chordTones, keyRoot, pitchClass, prettyKey, transposeChord, transposeKey, useSharps, type Chord } from './chords'
import type { Song } from './ireal'
import { normalizeChord } from './textchart'

function change(chord: Chord, first: number, group: number) {
  const { third, fifth, seventh } = chordTones(chord.quality)
  const dominant = third === 4 && seventh === 10
  const minor = third === 3 && fifth === 7
  const half = third === 3 && fifth === 6 && seventh === 10
  const major = third === 4 && fifth === 7 && !dominant
  return { chord, first, last: first, group, pc: pitchClass(chord.root), dominant, minor, major, half, seventh }
}
type Change = ReturnType<typeof change>

// Written bars, not expanded choruses: every result must be selectable on the chart.
function changes(song: Song, shift = 0) {
  const bars = buildMeasures(parseMusic(song.music))
  const sharps = useSharps(transposeKey(song.key, shift))
  const result: Change[] = []
  let group = 0
  for (const bar of bars) {
    if (bar.ending && Number(bar.ending) > 1) group++
    for (const { chord } of resolvedChords(bars, bar.index)) {
      if (!chord || chord.root === 'W') { group++; continue }
      const c = transposeChord(chord, shift, sharps)
      const prev = result.at(-1)
      if (prev?.group === group && chordLabel(prev.chord) === chordLabel(c)) prev.last = bar.index
      else result.push(change(c, bar.index, group))
    }
  }
  return result
}

const distance = (a: Change, b: Change) => (b.pc - a.pc + 12) % 12
const tonic = (a: Change) => prettyKey(a.chord.root + (a.minor ? '-' : ''))

export function harmonicMap(song: Song, shift = 0) {
  const notes = changes(song, shift)
  const home = keyRoot(transposeKey(song.key, shift)).pc
  const passages: { first: number; last: number; label: string }[] = []
  for (const [i, a] of notes.entries()) {
    const b = notes[i + 1], c = notes[i + 2], d = notes[i + 3]
    const add = (end: Change, label: string) => passages.push({ first: a.first, last: end.last, label })
    if (!b || b.group !== a.group) continue
    if (d?.group === a.group && (a.major || a.minor) && (b.minor || b.dominant) &&
      (c.minor || c.half) && d.dominant && distance(a,b) === 9 && distance(b,c) === 5 && distance(c,d) === 5) {
      add(d, `Turnaround · ${tonic(a)}`)
    }
    if (c?.group === a.group && (a.minor || a.half) && b.dominant && (c.major || c.minor) &&
      distance(a,b) === 5 && distance(b,c) === 5) {
      add(c, `${a.half ? 'iiø' : 'ii'} – V – ${c.minor ? 'i' : 'I'} · ${tonic(c)}`)
    }
    if (!a.dominant || !(b.major || b.minor || b.dominant)) continue
    if (distance(a,b) === 11 && !b.dominant) add(b, `Possible tritone sub → ${tonic(b)}`)
    if (distance(a,b) === 5) {
      const prev = notes[i - 1]
      if (prev?.group === a.group && (prev.minor || prev.half) && distance(prev,a) === 5 && !b.dominant) continue
      if (b.pc !== home) add(b, `Secondary dominant → ${chordLabel(b.chord)}`)
      else if (!b.dominant) add(b, `V – ${b.minor ? 'i' : 'I'} · ${tonic(b)}`)
    }
  }
  return { notes, passages }
}

// Cache parsed changes only for searches that actually look like progressions.
const cache = new WeakMap<Song, { music: string; notes: Change[] }>()
const degrees = new Map([['I',0], ['II',2], ['III',4], ['IV',5], ['V',7], ['VI',9], ['VII',11]])
const quality = (s: string) => s.replace(/^(-7b5|h7)$/, 'h').replace(/^\^7$/, '^')

function compile(query: string) {
  const parts = query.trim().replace(/([ivIVø7])-(?=[ivIV])/g, '$1 ').split(/[\s,|→–—]+/).filter(Boolean)
  if (parts.length < 2) return
  const roman = parts.every(p => /^[ivIV]+(?:7|ø7?)?$/.test(p))
  if (roman) {
    const pattern = parts.map(p => degrees.get(p.toUpperCase().replace(/Ø?7?$/, '')))
    return (a: Change, i: number, seq: Change[]) => pattern.every((pc,j) => {
      const n = seq[i+j], p = parts[j]
      if (pc == null || !n || n.group !== a.group || distance(a,n) !== (12 + pc - pattern[0]!) % 12) return false
      if (p.includes('ø')) return n.half
      if (/^[iv]/.test(p)) return n.minor || (pc === 2 && n.half)
      return p === 'V' || p.endsWith('7') ? n.dominant : n.major
    })
  }
  const pattern = parts.map(normalizeChord)
  if (pattern.some(c => !c)) return
  return (a: Change, i: number, seq: Change[]) => pattern.every((c,j) => {
    const n = seq[i+j]
    if (!c || !n || n.group !== a.group || n.pc !== pitchClass(c.root)) return false
    if (c.bass && (!n.chord.bass || pitchClass(c.bass) !== pitchClass(n.chord.bass))) return false
    if (c.quality === '7') return n.dominant
    if (!c.quality) return n.major
    if (c.quality === '-') return n.minor
    return quality(c.quality) === quality(n.chord.quality)
  })
}
let lastQuery = ''
let match: ReturnType<typeof compile>
export function matchingProgression(song: Song, query: string): boolean {
  if (query !== lastQuery) { lastQuery = query; match = compile(query) }
  if (!match) return false
  let entry = cache.get(song)
  if (!entry || entry.music !== song.music) {
    entry = { music: song.music, notes: changes(song) }
    cache.set(song, entry)
  }
  return entry.notes.some(match)
}
