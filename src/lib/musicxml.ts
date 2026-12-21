// Pepirreal: reads a melody from a MusicXML score (.musicxml/.xml, or compressed .mxl) that the
// user imports for a song. Only the first part and its first voice are used. Repeats and
// 1st/2nd endings are written out, so bar n of the melody lines up with bar n of the chart as
// played. A pickup bar becomes notes just before bar 1.

export interface MelodyNote {
  /** quarter-note beats from the start of the bar (a pickup note before bar 1 is negative) */
  t: number
  /** quarter-note beats */
  d: number
  midi: number
}

export interface Melody {
  title: string
  /** bars as played, repeats written out */
  bars: MelodyNote[][]
  /** for each bar as played, the bar of the score it comes from (index in the score) */
  source: number[]
  /** the key signature: semitones of the tonic above C (0-11), and whether it is minor */
  tonic: number
  minor: boolean
}

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
// major key tonic for each number of sharps (+) or flats (-)
const fifthsTonic = (f: number) => (((f * 7) % 12) + 12) % 12

const child = (el: Element, name: string) => Array.from(el.children).find((c) => c.localName === name) ?? null
const children = (el: Element, name: string) => Array.from(el.children).filter((c) => c.localName === name)
const text = (el: Element | null, name: string) => (el ? child(el, name)?.textContent?.trim() ?? '' : '')

interface RawBar {
  notes: MelodyNote[]
  length: number
  implicit: boolean
  forward: boolean
  backward: number // times to play the repeated section (0 = no repeat sign)
  ending: number[] // ending numbers that start here
  endingStop: boolean
}

export function parseMusicXml(xml: string): Melody {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new Error('This file is not MusicXML')
  const root = doc.documentElement
  if (root.localName === 'score-timewise') throw new Error('Timewise MusicXML is not supported: export the score as partwise MusicXML')
  const part = root.getElementsByTagName('part')[0]
  if (!part) throw new Error('The score has no parts')
  const title = text(child(root, 'work'), 'work-title') || text(root, 'movement-title') || ''
  let divisions = 1
  let tonic = 0
  let minor = false
  let keySet = false
  let beatsPerBar = 4
  const raw: RawBar[] = []
  let tie: MelodyNote | null = null
  for (const measure of children(part, 'measure')) {
    const bar: RawBar = { notes: [], length: 0, implicit: measure.getAttribute('implicit') === 'yes', forward: false, backward: 0, ending: [], endingStop: false }
    let pos = 0
    let max = 0
    let lastStart = 0
    for (const el of Array.from(measure.children)) {
      switch (el.localName) {
        case 'attributes': {
          const div = Number(text(el, 'divisions'))
          if (div > 0) divisions = div
          const key = child(el, 'key')
          if (key && !keySet) {
            const f = Number(text(key, 'fifths'))
            if (Number.isFinite(f)) {
              minor = text(key, 'mode') === 'minor'
              tonic = (fifthsTonic(f) + (minor ? 9 : 0)) % 12
              keySet = true
            }
          }
          const time = child(el, 'time')
          if (time) {
            const b = Number(text(time, 'beats'))
            const bt = Number(text(time, 'beat-type'))
            if (b > 0 && bt > 0) beatsPerBar = (b * 4) / bt
          }
          break
        }
        case 'backup':
          pos -= Number(text(el, 'duration')) / divisions || 0
          break
        case 'forward':
          pos += Number(text(el, 'duration')) / divisions || 0
          max = Math.max(max, pos)
          break
        case 'barline': {
          const rep = child(el, 'repeat')
          if (rep?.getAttribute('direction') === 'forward') bar.forward = true
          if (rep?.getAttribute('direction') === 'backward') bar.backward = Number(rep.getAttribute('times')) || 2
          const end = child(el, 'ending')
          if (end) {
            const type = end.getAttribute('type')
            if (type === 'start') bar.ending = (end.getAttribute('number') ?? '1').split(/[ ,]+/).map(Number).filter((n) => n > 0)
            else bar.endingStop = true
          }
          break
        }
        case 'note': {
          if (child(el, 'grace') || child(el, 'cue')) break
          const voice = text(el, 'voice') || '1'
          const dur = Number(text(el, 'duration')) / divisions || 0
          const isChord = !!child(el, 'chord')
          const start = isChord ? lastStart : pos
          if (!isChord) {
            lastStart = pos
            pos += dur
            max = Math.max(max, pos)
          }
          if (voice !== '1' || isChord) break // the melody: first voice, top note as written first
          const pitch = child(el, 'pitch')
          if (!pitch) {
            tie = null
            break
          }
          const midi = 12 * (Number(text(pitch, 'octave')) + 1) + STEP[text(pitch, 'step')] + (Number(text(pitch, 'alter')) || 0)
          const ties = children(el, 'tie').map((t) => t.getAttribute('type'))
          if (ties.includes('stop') && tie && tie.midi === midi) {
            tie.d += dur
            if (!ties.includes('start')) tie = null
            break
          }
          const note: MelodyNote = { t: start, d: dur, midi }
          bar.notes.push(note)
          tie = ties.includes('start') ? note : null
          break
        }
      }
    }
    bar.length = max
    raw.push(bar)
  }
  if (!raw.length) throw new Error('The score has no bars')
  // a tie into the next bar was added to the note it starts from, which may stretch past its bar: fine for playback
  // pickup: a short first bar (or one marked implicit) plays just before bar 1
  let pickup: MelodyNote[] = []
  if (raw.length > 1 && (raw[0].implicit || raw[0].length < beatsPerBar - 0.01) && raw[0].length > 0) {
    const len = raw[0].length
    pickup = raw[0].notes.map((n) => ({ ...n, t: n.t - len }))
    raw[0] = { ...raw[0], notes: [] }
    raw[0].length = 0
  }
  const start = pickup.length || raw[0].length === 0 ? 1 : 0
  // write out repeats and endings
  const order: number[] = []
  let i = start
  let repeatFrom = start
  let pass = 1
  let jumpedFrom = -1 // the bar with the repeat sign last taken back
  let guard = 0
  const endingOf = (k: number): number[] => {
    // the ending a bar belongs to: the last ending started at or before it that has not stopped
    for (let j = k; j >= repeatFrom; j--) {
      if (j < k && raw[j].endingStop) return []
      if (raw[j].ending.length) return raw[j].ending
    }
    return []
  }
  while (i < raw.length && guard++ < 5000) {
    const bar = raw[i]
    if (bar.forward && i !== repeatFrom) {
      repeatFrom = i
      pass = 1
    }
    const ending = endingOf(i)
    // past the repeated section and its endings: a new section starts
    if (!ending.length && pass > 1 && i > jumpedFrom && !bar.ending.length) {
      pass = 1
      repeatFrom = i
    }
    if (ending.length && !ending.includes(pass)) {
      i++
      continue
    }
    order.push(i)
    if (bar.backward && pass < bar.backward) {
      pass++
      jumpedFrom = i
      i = repeatFrom
      continue
    }
    if (bar.backward) {
      pass = 1
      repeatFrom = i + 1
    }
    i++
  }
  const bars = order.map((k) => raw[k].notes)
  if (bars.length) bars[0] = [...pickup, ...bars[0]]
  return { title, bars, source: order, tonic, minor }
}

/** semitones (-6..5) to add to a melody so that its key matches the chart's key */
export function keyShift(melody: Pick<Melody, 'tonic'>, chartKey: string): number {
  const m = /^([A-G])([b#]?)/.exec(chartKey)
  if (!m) return 0
  const root = (STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12
  const d = (((root - melody.tonic) % 12) + 12) % 12
  return d > 5 ? d - 12 : d
}

/** the MusicXML text of a .mxl (zipped) file: the score named in META-INF/container.xml */
export async function unzipMxl(data: ArrayBuffer): Promise<string> {
  const view = new DataView(data)
  const bytes = new Uint8Array(data)
  // find the end of central directory record
  let eocd = -1
  for (let p = bytes.length - 22; p >= Math.max(0, bytes.length - 65557); p--) {
    if (view.getUint32(p, true) === 0x06054b50) {
      eocd = p
      break
    }
  }
  if (eocd < 0) throw new Error('This .mxl file is damaged')
  const count = view.getUint16(eocd + 10, true)
  let p = view.getUint32(eocd + 16, true)
  const files = new Map<string, { method: number; size: number; offset: number }>()
  const dec = new TextDecoder()
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break
    const method = view.getUint16(p + 10, true)
    const size = view.getUint32(p + 20, true)
    const nameLen = view.getUint16(p + 28, true)
    const extra = view.getUint16(p + 30, true)
    const comment = view.getUint16(p + 32, true)
    const offset = view.getUint32(p + 42, true)
    files.set(dec.decode(bytes.subarray(p + 46, p + 46 + nameLen)), { method, size, offset })
    p += 46 + nameLen + extra + comment
  }
  const read = async (name: string) => {
    const f = files.get(name)
    if (!f) throw new Error(`Missing ${name}`)
    const start = f.offset + 30 + view.getUint16(f.offset + 26, true) + view.getUint16(f.offset + 28, true)
    const body = bytes.subarray(start, start + f.size)
    if (f.method === 0) return dec.decode(body)
    if (f.method !== 8) throw new Error('This .mxl file uses an unknown compression')
    const stream = new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    return await new Response(stream).text()
  }
  let rootName = [...files.keys()].find((k) => !k.startsWith('META-INF') && /\.(musicxml|xml)$/i.test(k))
  if (files.has('META-INF/container.xml')) {
    const m = /full-path="([^"]+)"/.exec(await read('META-INF/container.xml'))
    if (m) rootName = m[1]
  }
  if (!rootName) throw new Error('No score inside this .mxl file')
  return read(rootName)
}

/** the MusicXML text of an imported file, zipped or not */
export async function readScoreFile(file: File): Promise<string> {
  const data = await file.arrayBuffer()
  const head = new Uint8Array(data.slice(0, 4))
  if (head[0] === 0x50 && head[1] === 0x4b) return unzipMxl(data)
  return new TextDecoder().decode(data)
}
