// Pepirreal: the melody of a song from a MusicXML score the user imports. The score stays on
// this device. It is shown in the key the chart is played in (and for the reader's instrument),
// the bar being played is marked, and the band plays it with the backing (see the engine).
import { useEffect, useMemo, useRef, useState } from 'react'
import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay'
import type { PlaySettings } from '../audio/engine'
import { loadMelody, melodyFor, removeMelody, saveMelody, savedMelody, setMelodyShift, useMelodies } from '../lib/melodyStore'
import { readScoreFile } from '../lib/musicxml'
import type { Song } from '../lib/ireal'
import type { Measure } from '../lib/chart'
import { withChartChords } from '../lib/leadSheet'

interface Props {
  song: Song
  settings: PlaySettings
  /** semitones the chart is shown in, from its written key (transposition and the reader's instrument) */
  shownTranspose: number
  /** the melody bar being played (bar of the chorus), or null */
  playingBar: number | null
  playing: boolean
  loading: boolean
  onPlay: () => void
  onStop: () => void
  onChange: (patch: Partial<PlaySettings>, rebuild: boolean) => void
  measures: Measure[]
}

const SHIFTS = Array.from({ length: 12 }, (_, i) => i - 6)

export function MelodyView({ song, settings, shownTranspose, playingBar, playing, loading, onPlay, onStop, onChange, measures }: Props) {
  useMelodies()
  const saved = savedMelody(song.id)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => void loadMelody(song.id), [song.id])

  const importFile = async (file: File | undefined) => {
    if (!file) return
    setError('')
    setBusy(true)
    try {
      await saveMelody(song.id, file.name, await readScoreFile(file), song.key || 'C')
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Could not read this file')
    } finally {
      setBusy(false)
    }
  }
  const picker = (label: string, primary = false) => (
    <label className={`btn file${primary ? ' primary' : ''}`}>
      {busy ? 'Reading…' : label}
      <input type="file" accept=".musicxml,.xml,.mxl,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml" onChange={(e) => void importFile(e.target.files?.[0])} />
    </label>
  )

  if (saved === undefined) return <p className="muted">Loading…</p>
  if (!saved)
    return (
      <div className="melody-empty">
        <p>Add the melody of <strong>{song.title}</strong> as a MusicXML file (.musicxml, .xml or .mxl). It is written under the chart with the chords above it, and it moves to the key you choose. It can also play with the band (off unless you turn it on).</p>
        <p className="muted small">Export it from MuseScore, Sibelius, Finale, Dorico or a PDF reader such as PlayScore or Audiveris. Bar 1 of the score should be bar 1 of this chart. The score stays on this device: it is never uploaded or shared.</p>
        {error && <div className="editor-errors">{error}</div>}
        {picker('Add Melody…', true)}
      </div>
    )
  const m = melodyFor(song.id)
  const xml = m ? withChartChords(saved.xml, m, measures, saved.shift) : saved.xml
  return (
    <div className="melody-view">
      <div className="melody-tools">
        <button className="btn primary" onClick={playing ? onStop : onPlay} disabled={loading}>{playing ? 'Stop' : loading ? 'Loading…' : 'Play'}</button>
        <label className="melody-field">
          <span>Melody plays</span>
          <select value={settings.melody} onChange={(e) => onChange({ melody: e.target.value as PlaySettings['melody'] }, true)}>
            <option value="head">First and last chorus</option>
            <option value="always">Every chorus</option>
            <option value="off">Never</option>
          </select>
        </label>
        <label className="melody-field" title="Semitones from the score's key to the chart's written key">
          <span>Score key</span>
          <select value={saved.shift} onChange={(e) => void setMelodyShift(song.id, Number(e.target.value))}>
            {SHIFTS.map((n) => <option key={n} value={n}>{n === 0 ? 'Same as chart' : `${n > 0 ? '+' : '−'}${Math.abs(n)} semitone${Math.abs(n) === 1 ? '' : 's'}`}</option>)}
          </select>
        </label>
      </div>
      {error && <div className="editor-errors">{error}</div>}
      <Score xml={xml} transpose={saved.shift + shownTranspose} bar={playingBar === null || !m ? null : m.source[playingBar] ?? null} />
      <div className="melody-foot">
        <span className="muted small">{saved.name} · {m ? `${m.bars.length} bars` : 'unreadable'} · on this device only</span>
        {picker('Replace…')}
        <button className="btn danger" onClick={() => void removeMelody(song.id)}>Remove</button>
      </div>
    </div>
  )
}

/** Pepirreal: the melody written out under the chart, as a lead sheet with the chart's chords */
export function LeadSheet({ song, measures, shownTranspose, playingBar, onEdit }: { song: Song; measures: Measure[]; shownTranspose: number; playingBar: number | null; onEdit: () => void }) {
  useMelodies()
  useEffect(() => void loadMelody(song.id), [song.id])
  const saved = savedMelody(song.id)
  const m = melodyFor(song.id)
  const xml = useMemo(() => (saved && m ? withChartChords(saved.xml, m, measures, saved.shift) : saved?.xml ?? ''), [saved, m, measures])
  if (!saved) return null
  return (
    <section className="lead-sheet" aria-label="Melodía">
      <div className="lead-sheet-head">
        <span>Melodía</span>
        <button className="btn small" onClick={onEdit}>Ajustes de la melodía</button>
      </div>
      <Score xml={xml} transpose={saved.shift + shownTranspose} bar={playingBar === null || !m ? null : m.source[playingBar] ?? null} title={false} follow={false} />
    </section>
  )
}

/** the score drawn by OpenSheetMusicDisplay, transposed, with the bar being played marked */
function Score({ xml, transpose, bar, title = true, follow = true }: { xml: string; transpose: number; bar: number | null; title?: boolean; follow?: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const mark = useRef<HTMLDivElement>(null)
  const osmd = useRef<OpenSheetMusicDisplay | null>(null)
  const [ready, setReady] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    setFailed(false)
    void (async () => {
      try {
        const { OpenSheetMusicDisplay, TransposeCalculator } = await import('opensheetmusicdisplay')
        if (!live || !host.current) return
        host.current.querySelector('.osmd')?.remove()
        const el = document.createElement('div')
        el.className = 'osmd'
        host.current.prepend(el)
        const o = new OpenSheetMusicDisplay(el, { autoResize: true, backend: 'svg', drawTitle: title, drawSubtitle: title, drawComposer: title, drawLyricist: false, drawCredits: title, drawPartNames: false, drawingParameters: 'compacttight', followCursor: false, disableCursor: true })
        o.TransposeCalculator = new TransposeCalculator()
        await o.load(xml)
        if (!live) return
        osmd.current = o
        setReady((n) => n + 1)
      } catch {
        if (live) setFailed(true)
      }
    })()
    return () => {
      live = false
      osmd.current?.clear()
      osmd.current = null
    }
  }, [xml, title])
  useEffect(() => {
    const o = osmd.current
    if (!o) return
    try {
      o.Sheet.Transpose = ((transpose % 12) + 18) % 12 - 6
      o.updateGraphic()
      o.render()
    } catch {
      setFailed(true)
    }
  }, [transpose, ready])
  useEffect(() => {
    const o = osmd.current
    const box = mark.current
    if (!o || !box) return
    const gm = bar === null ? null : o.GraphicSheet?.MeasureList?.[bar]?.[0]
    if (!gm) {
      box.style.display = 'none'
      return
    }
    const unit = 10 * o.Zoom
    const ps = gm.PositionAndShape
    box.style.display = 'block'
    box.style.left = `${ps.AbsolutePosition.x * unit}px`
    box.style.top = `${(ps.AbsolutePosition.y - 2.5) * unit}px`
    box.style.width = `${ps.Size.width * unit}px`
    box.style.height = `${9 * unit}px`
    if (follow) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [bar, ready, transpose, follow])
  if (failed) return <p className="editor-errors">This score could not be drawn. It still plays with the band.</p>
  return (
    <div className="melody-score" ref={host}>
      <div className="melody-mark" ref={mark} />
    </div>
  )
}
