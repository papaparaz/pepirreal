// Pepirreal: the melody score shown as a lead sheet. A score without chord symbols gets the
// chart's chords written in (as MusicXML <harmony>), in the score's own key, so that when the
// score is transposed the chords move with the notes.
import { expandForm, resolvedChords, type Measure } from './chart'
import { transposeChord, type Chord } from './chords'
import type { Melody } from './musicxml'

const child = (el: Element, name: string) => Array.from(el.children).find((c) => c.localName === name) ?? null

interface Degree {
  value: number
  alter: number
  type: 'add' | 'alter' | 'subtract'
}

/** an iReal quality ("-7", "^7#11", "7b9", "h7"…) as a MusicXML chord kind plus added or altered degrees */
export function chordKind(quality: string): { kind: string; degrees: Degree[] } {
  let q = quality.replace(/\*([^*]*)\*/g, '$1').trim()
  const degrees: Degree[] = []
  let kind = 'major'
  const take = (re: RegExp, k: string) => {
    const m = q.match(re)
    if (!m) return false
    kind = k
    q = q.slice(m[0].length)
    return true
  }
  if (q.startsWith('alt')) q = '7' + q
  void (
    take(/^-\^(7|9|11|13)?/, 'major-minor') ||
    take(/^h(7|9)?/, 'half-diminished') ||
    take(/^o7/, 'diminished-seventh') ||
    take(/^o/, 'diminished') ||
    take(/^\^13/, 'major-13th') ||
    take(/^\^9/, 'major-ninth') ||
    take(/^\^7?/, 'major-seventh') ||
    take(/^-13/, 'minor-13th') ||
    take(/^-11/, 'minor-11th') ||
    take(/^-9/, 'minor-ninth') ||
    take(/^-7/, 'minor-seventh') ||
    take(/^-69/, 'minor-sixth') && degrees.push({ value: 9, alter: 0, type: 'add' }) ||
    take(/^-6/, 'minor-sixth') ||
    take(/^-/, 'minor') ||
    take(/^\+7/, 'augmented-seventh') ||
    take(/^\+/, 'augmented') ||
    take(/^7sus4?|^9sus4?|^13sus4?/, 'suspended-fourth') && degrees.push({ value: 7, alter: -1, type: 'add' }) ||
    take(/^sus2/, 'suspended-second') ||
    take(/^sus4?/, 'suspended-fourth') ||
    take(/^13/, 'dominant-13th') ||
    take(/^11/, 'dominant-11th') ||
    take(/^9/, 'dominant-ninth') ||
    take(/^7/, 'dominant') ||
    take(/^69/, 'major-sixth') && degrees.push({ value: 9, alter: 0, type: 'add' }) ||
    take(/^6/, 'major-sixth') ||
    take(/^(2|add9)/, 'major') && degrees.push({ value: 9, alter: 0, type: 'add' })
  )
  if (/^alt/.test(q)) {
    degrees.push({ value: 9, alter: -1, type: 'add' }, { value: 13, alter: -1, type: 'add' })
    q = q.slice(3)
  }
  for (const m of q.matchAll(/([b#])(5|9|11|13)/g)) {
    const value = Number(m[2])
    degrees.push({ value, alter: m[1] === 'b' ? -1 : 1, type: value === 5 ? 'alter' : 'add' })
  }
  return { kind, degrees }
}

const SHARP_TONICS = new Set([7, 2, 9, 4, 11, 6])

function harmonyXml(doc: Document, c: Chord, ns: string | null) {
  const el = (name: string, text?: string | number) => {
    const e = doc.createElementNS(ns, name)
    if (text !== undefined) e.textContent = String(text)
    return e
  }
  const note = (n: string) => ({ step: n[0], alter: n.slice(1) === 'b' ? -1 : n.slice(1) === '#' ? 1 : 0 })
  const h = el('harmony')
  const root = c.root === 'W' && c.bass ? c.bass : c.root
  const r = note(root)
  const rootEl = el('root')
  rootEl.append(el('root-step', r.step))
  if (r.alter) rootEl.append(el('root-alter', r.alter))
  h.append(rootEl)
  const { kind, degrees } = chordKind(c.quality)
  h.append(el('kind', kind))
  if (c.bass && c.root !== 'W') {
    const b = note(c.bass)
    const bassEl = el('bass')
    bassEl.append(el('bass-step', b.step))
    if (b.alter) bassEl.append(el('bass-alter', b.alter))
    h.append(bassEl)
  }
  for (const d of degrees) {
    const de = el('degree')
    de.append(el('degree-value', d.value), el('degree-alter', d.alter), el('degree-type', d.type))
    h.append(de)
  }
  return h
}

/** true when the score already has chord symbols */
export const hasChordSymbols = (xml: string) => /<harmony[\s>]/.test(xml)

/**
 * The score with the chart's chords written above the melody, when it has none of its own.
 * `shift` is the melody's shift: semitones from the score's key to the chart's written key.
 */
export function withChartChords(xml: string, melody: Melody, measures: Measure[], shift: number): string {
  if (hasChordSymbols(xml) || !measures.length) return xml
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) return xml
  const part = doc.getElementsByTagName('part')[0]
  if (!part) return xml
  const ns = doc.documentElement.namespaceURI
  const form = expandForm(measures, { first: true, last: false })
  // the chart bar each bar of the score is played as (the first time it is played)
  const chartBar = new Map<number, number>()
  melody.source.forEach((s, p) => {
    if (!chartBar.has(s) && form[p] !== undefined) chartBar.set(s, form[p])
  })
  const sharps = SHARP_TONICS.has(melody.tonic)
  let divisions = 1
  Array.from(part.children)
    .filter((m) => m.localName === 'measure')
    .forEach((measure, s) => {
      const d = Number(child(child(measure, 'attributes') ?? measure, 'divisions')?.textContent)
      if (d > 0) divisions = d
      const mi = chartBar.get(s)
      // a bar marked as a repeat of the one before shows no chord, as on a written lead sheet
      if (mi === undefined || !measures[mi].chords.length) return
      const chords = resolvedChords(measures, mi).filter((c) => c.chord && !c.hold)
      if (!chords.length) return
      // the elements of the first voice with the time each starts at, to put each chord just before its note
      const starts: { el: Element; at: number }[] = []
      let pos = 0
      for (const e of Array.from(measure.children)) {
        if (e.localName === 'backup') break
        if (e.localName === 'note') {
          if (child(e, 'chord')) continue
          starts.push({ el: e, at: pos })
          pos += Number(child(e, 'duration')?.textContent) || 0
        } else if (e.localName === 'forward') pos += Number(child(e, 'duration')?.textContent) || 0
      }
      for (const mc of chords) {
        const at = mc.beat * divisions
        const h = harmonyXml(doc, transposeChord(mc.chord as Chord, -shift, sharps), ns)
        // the note sounding when the chord comes in, and how far into it the chord is
        const on = [...starts].reverse().find((x) => x.at <= at + 1e-6) ?? starts[0]
        const off = on ? Math.round(at - on.at) : 0
        if (off > 0) h.append(Object.assign(doc.createElementNS(ns, 'offset'), { textContent: String(off) }))
        if (on) measure.insertBefore(h, on.el)
        else measure.append(h)
      }
    })
  return new XMLSerializer().serializeToString(doc)
}
