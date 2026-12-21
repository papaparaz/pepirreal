// Jazz guitar voicings: the closed, movable shapes jazz players comp with (shells, drop 2 and
// drop 3), the root (or a slash chord's bass) on the 6th or 5th string, no open strings.
// A chord whose written notes don't fit over the root in a four-fret reach goes rootless, then
// takes a five-fret reach.
import { chordNotes } from '../audio/voicing'
import { chordIntervals, chordTones, pitchClass, type Chord } from './chords'

export const GUITAR = [40, 45, 50, 55, 59, 64] // E A D G B E

/** guitar diagrams: closed jazz shapes or open-position chords */
export type GuitarVoicings = 'jazz' | 'open'

/** The strings a shape sounds, low E = 0; the strings left out are muted (×). */
const SHAPES: { strings: number[]; bonus: number }[] = [
  { strings: [0, 2, 3], bonus: 0 }, // shell: R 7 3
  { strings: [0, 2, 3, 4], bonus: 1 }, // drop 3: R 7 3 5
  { strings: [0, 2, 3, 4, 5], bonus: 0.5 }, // drop 3 with a tension on top
  { strings: [0, 1, 2, 3], bonus: -1.5 }, // drop 2 on the low strings
  { strings: [0, 1, 2], bonus: -1.5 }, // low shell, power chord
  { strings: [1, 2, 3], bonus: 0 }, // shell: R 3 7
  { strings: [1, 2, 3, 4], bonus: 1 }, // drop 2: R 5 7 3
  { strings: [1, 3, 4, 5], bonus: 1 }, // drop 3: R 7 3 5
  { strings: [1, 2, 3, 4, 5], bonus: 0.5 }, // drop 2 with a tension on top
]

/** Rootless shapes, only when no shape over the root holds every written note. */
const ROOTLESS: { strings: number[]; bonus: number }[] = [
  { strings: [2, 3, 4, 5], bonus: 1 }, // drop 2 on the top strings
  { strings: [1, 2, 3, 4], bonus: 0 },
  { strings: [1, 3, 4, 5], bonus: 0 },
]

export interface JazzTones {
  /** pitch classes above the root the shape may hold */
  allowed: Set<number>
  /** each must sound: the 3rd (or the sus 4th), the 7th or 6th, every written alteration and the top named extension */
  must: number[]
  /** other notes worth sounding (a triad's 5th, the 9th a 13th implies) and how much */
  want: Map<number, number>
  /** at least one of these must sound ("alt" chords) */
  anyOf: number[]
}

export function jazzTones(quality: string): JazzTones {
  const t = chordTones(quality)
  const written = chordIntervals(quality)
  const { required, anyOf } = chordNotes(quality)
  // every written note but the root and a plain 5th ("alt" takes any one alteration), bar the 9th
  // a 13th or 11th implies: that gives way to the 13th or 11th the chord names
  const implied9 = t.seventh !== null && (written.includes(9) || written.includes(5)) && !/(^|[^b#\d])9/.test(quality)
  const must = required.filter((x) => !(implied9 && x === 2))
  if (t.third === null && !t.sus) must.push(7) // power chord
  const want = new Map<number, number>()
  if (implied9) want.set(2, 3)
  if (t.seventh === null && !must.includes(t.fifth) && written.includes(t.fifth)) want.set(t.fifth, 5)
  return { allowed: new Set(written), must, want, anyOf }
}

const cache = new Map<string, (number | null)[] | null>()

/** The best jazz shape for the chord: frets per string, low E first, null = muted. */
export function jazzFretting(chord: Chord): (number | null)[] | null {
  const key = `${chord.root}${chord.quality}/${chord.bass ?? ''}`
  if (cache.has(key)) return cache.get(key)!
  const r = search(chord)
  cache.set(key, r)
  return r
}

function search(chord: Chord): (number | null)[] | null {
  if (chord.root === 'W' && !chord.bass) return null
  const root = pitchClass(chord.root === 'W' ? chord.bass! : chord.root)
  const bass = chord.bass ? pitchClass(chord.bass) : root
  // a slash chord keeps its bass; a plain one goes rootless only when it must
  for (const span of [3, 4]) {
    const r = searchShapes(chord, root, bass, SHAPES, span) ?? (bass === root ? searchShapes(chord, root, null, ROOTLESS, span) : null)
    if (r) return r
  }
  return null
}

/** The best shape over `bass` (null: rootless) with a reach of `span` frets past the lowest. */
function searchShapes(chord: Chord, root: number, bass: number | null, shapes: typeof SHAPES, span: number): (number | null)[] | null {
  const tones = jazzTones(chord.quality)
  const rel = (midi: number) => (midi - root + 120) % 12
  // the bass may be a note outside the chord (C/D); every other note is a chord tone, a rootless shape has no root
  const ok = (midi: number) => (bass === null ? rel(midi) !== 0 && tones.allowed.has(rel(midi)) : tones.allowed.has(rel(midi)) || midi % 12 === bass)
  const lowest = (midi: number) => (bass === null ? ok(midi) : midi % 12 === bass)
  let best: (number | null)[] | null = null
  let bestScore = -Infinity
  for (const { strings, bonus } of shapes) {
    const low = strings[0]
    for (let bf = 1; bf <= 12; bf++) {
      if (!lowest(GUITAR[low] + bf)) continue
      const opts = strings.slice(1).map((s) => {
        const o: number[] = []
        for (let f = Math.max(1, bf - span); f <= bf + span; f++) if (ok(GUITAR[s] + f)) o.push(f)
        return o
      })
      const frets: number[] = [bf]
      const walk = (k: number) => {
        if (k === opts.length) {
          const score = rate(strings, frets, tones, root, bass, span) + bonus
          if (score > bestScore) {
            bestScore = score
            best = GUITAR.map((_, s) => (strings.includes(s) ? frets[strings.indexOf(s)] : null))
          }
          return
        }
        for (const f of opts[k]) {
          frets.push(f)
          walk(k + 1)
          frets.pop()
        }
      }
      walk(0)
    }
  }
  return best
}

/** How good a jazz shape is, -Infinity when it is unplayable or leaves out a note it needs. */
function rate(strings: number[], frets: number[], t: JazzTones, root: number, bass: number | null, span: number): number {
  const notes = strings.map((s, k) => GUITAR[s] + frets[k])
  const rels = notes.map((n) => (n - root + 120) % 12)
  const have = new Set(rels)
  if (!t.must.every((x) => have.has(x))) return -Infinity
  if (t.anyOf.length && !t.anyOf.some((x) => have.has(x))) return -Infinity
  // ascending pitch, string by string, and the reach
  for (let k = 1; k < notes.length; k++) if (notes[k] <= notes[k - 1]) return -Infinity
  const lo = Math.min(...frets)
  const hi = Math.max(...frets)
  if (hi - lo > span) return -Infinity
  // four fingers: the notes at the lowest fret share a barre, unless it would cross a muted string
  const loStrings = strings.filter((_, k) => frets[k] === lo)
  const atLo = loStrings.length
  const barre = loStrings[atLo - 1] - loStrings[0] === strings.indexOf(loStrings[atLo - 1]) - strings.indexOf(loStrings[0])
  if (frets.length - (barre ? atLo - 1 : 0) > 4) return -Infinity
  // no reaching back from the bass over a barre: at most one finger two frets behind it
  if (frets[0] - lo > 2 || (frets[0] - lo === 2 && atLo > 1)) return -Infinity
  let score = 0
  for (const x of have) score += t.want.get(x) ?? 2.5
  // only the root and a plain 5th double
  const doubled = rels.length - have.size
  if (doubled) {
    const counts = new Map<number, number>()
    for (const x of rels) counts.set(x, (counts.get(x) ?? 0) + 1)
    for (const [x, n] of counts) if (n > 1) {
      if (x !== 0 && x !== 7 && (x + root) % 12 !== bass) return -Infinity
      score -= (n - 1) * 1.5
    }
  }
  // a slash chord keeps its root above the bass when it can
  if (bass !== null && bass !== root && have.has(0)) score += 2
  // a tension on top sings
  const top = rels[rels.length - 1]
  if (t.want.has(top) && top !== 7) score += 1.5
  // no muddy close intervals down low, no half steps between neighbouring voices
  if (notes[0] < 46 && notes[1] - notes[0] < 5) score -= 3
  for (let k = 1; k < notes.length; k++) if (notes[k] - notes[k - 1] === 1) score -= 2
  score -= (hi - lo) * 0.6
  // sensible position: frets 1 to 10, best around the 5th
  score -= Math.abs(frets[0] - 5) * 0.35 + Math.max(0, hi - 10) * 1.5
  return score
}

/** The notes a fretting sounds, low string first (MIDI). */
export function frettedNotes(frets: (number | null)[], tuning: number[]): number[] {
  return frets.flatMap((f, s) => (f === null ? [] : [tuning[s] + f]))
}

export type Frets = (number | null)[]
export type ShapeMode = 'auto' | 'extended' | 'shell' | 'drop2' | 'drop3' | 'rootless'

function position(frets: Frets) {
  return Math.min(...frets.filter((f): f is number => f !== null && f > 0))
}

/** Place the ordered voices on each string set without octave displacement. */
function grips(root: number, voices: number[], sets: number[][]): Frets[] {
  const out: Frets[] = []
  for (const strings of sets) {
    for (let low = 1; low <= 16; low++) {
      let note = GUITAR[strings[0]] + low
      if ((note - root) % 12 !== voices[0]) continue
      const frets: Frets = GUITAR.map(() => null)
      for (const [i, s] of strings.entries()) {
        if (i) note += (voices[i] - voices[i - 1] + 12) % 12 || 12
        frets[s] = note - GUITAR[s]
      }
      const min = Math.min(...strings.map(s => frets[s]!))
      const max = Math.max(...strings.map(s => frets[s]!))
      if (min >= 1 && max <= 17 && max - min <= 4) out.push(frets)
    }
  }
  return out
}

const adjacent = [[0, 1, 2, 3], [1, 2, 3, 4], [2, 3, 4, 5]]
const skipped = [[0, 2, 3, 4], [1, 3, 4, 5]]

/** Optional comping colors, never edits to the chart. A dominant resolving to
 * minor gets the minor tonic's third (♭13), not its major third. */
export function compingColors(chord: Chord, next?: Chord): string[] {
  const q = chord.quality
  if (chord.bass) return [q]
  if (q === '7') {
    const minor = next && (pitchClass(next.root) - pitchClass(chord.root) + 12) % 12 === 5
      && next.quality.startsWith('-')
    return minor ? ['7b13', '7b9', q] : ['13', '9', q]
  }
  if (q === '-7') return ['-9', '-11', q]
  if (q === '^7' || q === '^') return ['^9', '^13', q]
  return [q]
}

// A seventh-chord shell with one upper color; with a bass player, replace
// the root with another color. Keep the 3rd and 7th in both families.
function coloredGrips(c: Chord, rootless: boolean) {
  if (c.bass || !['13', '9', '7b13', '7b9', '-9', '-11', '^9', '^13'].includes(c.quality)) return []
  const root = pitchClass(c.root)
  const t = chordTones(c.quality)
  const third = t.third!, seventh = t.seventh!, color = t.tensions.at(-1)!
  if (!rootless) {
    const sets = [[0, 2, 3, 4], [1, 2, 3, 4], [2, 3, 4, 5], [1, 3, 4, 5]]
    return [[0, seventh, third, color], [0, third, seventh, color]].flatMap(v => grips(root, v, sets))
  }
  const sets = adjacent.slice(1)
  const extra = color === 9 || color === 5 ? 2 : color === 8 ? 1 : 7
  // Two common inversions; a dominant 13 sounds 3–♭7–9–13 or ♭7–3–13–9.
  const full = [[third, seventh, extra, color], [seventh, third, color, extra]]
    .flatMap(v => grips(root, v, sets))
  if (full.length) return full
  return [[third, seventh, color], [seventh, third, color]]
    .flatMap(v => grips(root, v, [[1, 2, 3], [2, 3, 4], [3, 4, 5]]))
}

function candidates(c: Chord, mode: ShapeMode): Frets[] {
  if (c.root === 'W') return []
  const root = pitchClass(c.root)
  const bass = c.bass ? (pitchClass(c.bass) + 12 - root) % 12 : 0
  const t = chordTones(c.quality)
  const third = t.third ?? t.sus ?? t.fifth
  const guide = t.seventh ?? (t.tensions.includes(9) ? 9 : t.fifth)
  if (mode === 'shell') {
    // Leave extensions to the melody; a slash bass replaces the root.
    const upper = [third, guide].filter(n => n !== bass)
    if (upper.length === 1) upper.push(0)
    return [upper, upper.slice().reverse()].flatMap(pair =>
      grips(root, [bass, ...pair], [[0, 2, 3], [1, 2, 3], [1, 3, 4], [2, 3, 4], [0, 1, 2]]))
  }
  if (mode === 'extended' || mode === 'rootless') {
    const colored = coloredGrips(c, mode === 'rootless')
    if (colored.length) return colored
    if (mode === 'extended') {
      if (!c.bass && ['^', '^7', '-7', '7'].includes(c.quality)) return candidates(c, 'shell')
      const written = jazzFretting(c)
      return written ? [written] : []
    }
  }
  if (mode === 'auto') {
    const classic = jazzFretting(c)
    const drops = [...candidates(c, 'drop2'), ...candidates(c, 'drop3')]
    return classic ? [classic, ...drops] : drops
  }
  const rootless = mode === 'rootless'
  // Keep the guide tones and named color first. A triad doubles the root.
  const tones = jazzTones(c.quality)
  const colors = [...tones.must, ...tones.anyOf].filter(n => n !== third && n !== guide)
  const pool = [third, guide, ...colors, t.fifth, ...t.tensions]
  if (!rootless) pool.unshift(0)
  if (bass) pool.unshift(bass)
  const voices = [...new Set(pool)].slice(0, 4)
  if (!rootless && voices.length === 3) voices.push(0)
  voices.sort((a, b) => a - b)
  const out: Frets[] = []
  for (let i = 0; i < voices.length; i++) {
    const v = [...voices.slice(i), ...voices.slice(0, i)]
    if (bass && v[0] !== bass) continue
    if (v.length === 4) {
      // Starting at the dropped voice in cyclic order, the other three
      // retain their order from the original close-position inversion.
      if (mode !== 'drop3') out.push(...grips(root, [v[0], v[2], v[3], v[1]], adjacent))
      if (mode !== 'drop2') out.push(...grips(root, [v[0], v[3], v[1], v[2]], skipped))
    } else if (rootless) {
      const sets = [[1, 2, 3], [2, 3, 4], [3, 4, 5]].map(strings => strings.slice(-v.length))
      out.push(...grips(root, v, sets))
    }
  }
  return out
}

function effort(f: Frets, target: number) {
  const low = position(f)
  const span = Math.max(...f.map(x => x ?? 0)) - low
  return Math.abs(low - target) * 1.4 + span * 0.6 + (span === 4 ? 3 : 0)
}

/** A three-note chart shape (low E first), or null for a non-chord. */
export function shellFretting(chord: Chord, fret = 3): Frets | null {
  return candidates(chord, 'shell').sort((a, b) => effort(a, fret) - effort(b, fret))[0] ?? null
}

function movement(a: Frets, b: Frets) {
  let cost = 0
  for (let i = 0; i < 6; i++) {
    const x = a[i], y = b[i]
    if (x !== y) cost += x === null || y === null ? 3 : Math.abs(x - y) + 0.5
  }
  return cost
}

/** Minimum total hand travel plus position cost, not a greedy chord-by-chord choice. */
export function guitarPath(chords: Chord[], mode: ShapeMode, fret: number, optimize: boolean) {
  const cache = new Map<string, Frets[]>()
  const rows: { frets: Frets; cost: number; prev: number; fallback: boolean }[][] = []
  for (const chord of chords) {
    const key = `${chord.root}:${chord.quality}/${chord.bass ?? ''}`
    if (!cache.has(key)) cache.set(key, candidates(chord, mode))
    const all = cache.get(key)!
    // Voice leading can choose nearby inversions, but shouldn't move the
    // entire phrase up the neck against the player's position request.
    const distance = (f: Frets) => Math.abs(position(f) - fret)
    const nearest = Math.min(...all.map(distance))
    const grips = mode === 'extended' || mode === 'rootless'
      ? all.filter(f => distance(f) <= nearest + 1) : all
    const fallback = !grips.length
    const options = fallback ? [jazzFretting(chord) ?? GUITAR.map(() => null)] : grips
    const last = rows.at(-1)
    rows.push(options.map(frets => {
      let cost = last ? Infinity : 0, prev = 0
      last?.forEach((a, i) => {
        const total = a.cost + (optimize ? movement(a.frets, frets) : 0)
        if (total < cost) { cost = total; prev = i }
      })
      if (frets.some(Boolean)) cost += effort(frets, fret)
      return { frets, cost, prev, fallback }
    }))
  }
  const last = rows.at(-1)
  if (!last) return []
  let index = last.reduce((best, x, i) => x.cost < last[best].cost ? i : best, 0)
  return rows.reverse().map(row => {
    const shape = row[index]
    index = shape.prev
    return { frets: shape.frets, fallback: shape.fallback }
  }).reverse()
}
