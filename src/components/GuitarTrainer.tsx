import { useEffect, useMemo, useState } from 'react'
import { player, type PlaySettings, type Visual } from '../audio/engine'
import { buildMeasures, parseMusic, resolvedChords } from '../lib/chart'
import { chordLabel, chordTones, displayChord, noteName, pitchClass, prettyNote, transposeKey, useSharps } from '../lib/chords'
import { compingColors, frettedNotes, GUITAR, guitarPath, type ShapeMode } from '../lib/guitar'
import type { Song } from '../lib/ireal'
import { findFretting } from './ChordDiagram'
import './GuitarTrainer.css'

const modes = { extended: 'Shell + color', shell: 'Shells only', auto: 'Auto', drop2: 'Drop 2', drop3: 'Drop 3', rootless: 'Rootless', open: 'Open' }

export function GuitarTrainer({ song, settings, onClose }: { song: Song; settings: PlaySettings; onClose: () => void }) {
  const [mode, setMode] = useState<keyof typeof modes>('extended')
  const [choices, setChoices] = useState<Record<number, string>>({})
  const [fret, setFret] = useState(3)
  const [lead, setLead] = useState(true)
  const [index, setIndex] = useState(0)
  const [quiz, setQuiz] = useState(false)
  const [answer, setAnswer] = useState(-1)
  const [error, setError] = useState(false)
  const [live, setLive] = useState<Visual | null>(null)
  const [running, setRunning] = useState(false)
  const [heldKey, setHeldKey] = useState<number | null>(null)
  const tp = live?.transpose ?? (running ? settings.transpose : heldKey ?? settings.transpose)
  const key = transposeKey(song.key || 'C', tp)
  const steps = useMemo(() => {
    const measures = buildMeasures(parseMusic(song.music))
    return measures.flatMap((_, bar) => resolvedChords(measures, bar).flatMap(({ chord, beat }) =>
      chord && chord.root !== 'W' ? [{ bar, beat, chord: displayChord(chord, tp, key, 'auto') }] : []))
  }, [song.music, tp, key])
  useEffect(() => {
    function follow(v: Visual | null, playing: boolean, loading: boolean) {
      const active = player.song?.id === song.id && (playing || loading)
      setRunning(active)
      setLive(active ? v : null)
      if (active && v && !v.intro) {
        const i = steps.findLastIndex(s => s.bar === v.measure && s.beat * settings.barLength <= v.beat + 1e-6)
        if (i >= 0) setIndex(i)
      }
    }
    follow(player.last, player.playing, player.loading)
    return player.subscribe(follow)
  }, [steps, song.id, settings.barLength])
  const open = mode === 'open'
  const colorful = mode === 'extended' || mode === 'rootless'
  const colors = useMemo(() => steps.map(({ chord }, j) =>
    colorful ? compingColors(chord, steps[j + 1]?.chord) : [chord.quality]), [steps, colorful])
  const voiced = useMemo(() => steps.map(({ chord }, j) => ({
    ...chord, quality: colors[j].includes(choices[j]) ? choices[j] : colors[j][0],
  })), [steps, colors, choices])
  const path = useMemo(() => open ? steps.map(({ chord }) => ({
    frets: findFretting(chord, GUITAR) ?? GUITAR.map(() => null), fallback: false,
  })) : guitarPath(voiced, mode, fret, lead), [steps, voiced, open, mode, fret, lead])
  if (!steps.length) return <p>No chords to practice in this chart.</p>
  const i = index % steps.length
  const next = (i + 1) % steps.length
  const { chord, bar } = steps[i]
  const { frets, fallback } = path[i]
  const notes = frettedNotes(frets, GUITAR)
  const common = frettedNotes(path[next].frets, GUITAR).map(n => n % 12)
  const first = Math.max(...frets.map(f => f ?? 0)) <= 5 ? 1 : Math.min(...frets.filter((x): x is number => !!x))
  const t = chordTones(voiced[i].quality)
  const degrees = ['R', '♭9', t.sus === 2 ? '2' : '9', t.third === 3 ? '♭3' : '♯9', '3', t.sus ? '4' : '11',
    t.fifth === 6 ? '♭5' : '♯11', '5', t.fifth === 8 ? '♯5' : '♭13', t.seventh === 9 ? '♭♭7' : t.seventh ? '13' : '6', '♭7', '7']
  function play(midi: number[]) {
    setError(false)
    void player.preview(midi, 'guitar').catch(() => setError(true))
  }
  function move(to: number) {
    if (running) {
      setHeldKey(tp)
      player.stop()
    }
    setIndex(to)
    setAnswer(-1)
    play(frettedNotes(path[to].frets, GUITAR))
  }
  return <div className="gt">
    <div className="gt-row">
      <select aria-label="Voicing" value={mode} onChange={e => setMode(e.target.value as ShapeMode | 'open')}>
        {Object.entries(modes).map(([v, name]) => <option value={v} key={v}>{name}</option>)}
      </select>
      {!open && <label>Near fret {fret}<input aria-label="Fret position" type="range" min={1} max={12} value={fret} onChange={e => setFret(+e.target.value)} /></label>}
    </div>
    <div className="gt-row">
      {!open && <label><input type="checkbox" checked={lead} onChange={() => setLead(!lead)} />Voice leading</label>}
      <label><input type="checkbox" checked={quiz} onChange={() => { setQuiz(!quiz); setAnswer(-1) }} />Memorize</label>
    </div>
    <div className="gt-row gt-now">
      <div>Bar {bar + 1}<strong>{chordLabel(chord)}</strong></div>
      <button onClick={() => move(next)}>Next →<strong>{chordLabel(steps[next].chord)}</strong></button>
    </div>
    {colorful && <div className="gt-colors" role="group" aria-label="Play over the written chord">
      <span>Play</span>
      {colors[i].length === 1 ? <span>{chordLabel(chord)} as written</span> : colors[i].map(q =>
        <button key={q} aria-pressed={voiced[i].quality === q} onClick={() => {
          setChoices(prev => ({ ...prev, [i]: q }))
          const selected = voiced.slice()
          selected[i] = { ...chord, quality: q }
          play(frettedNotes(guitarPath(selected, mode, fret, lead)[i].frets, GUITAR))
        }}>{chordLabel({ ...chord, quality: q })}</button>)}
    </div>}
    {quiz && answer !== i ? <div className="gt-board"><button className="btn" onClick={() => setAnswer(i)}>Reveal shape</button></div> : <>
      <div className="gt-board">
        <div>{Array.from({ length: 5 }, (_, j) => <span key={j}>{first + j}</span>)}</div>
        {frets.map((f, s) => {
          const n = GUITAR[s] + (f ?? 0)
          const degree = degrees[(n - pitchClass(chord.root)) % 12]
          return <button key={s} disabled={f === null} onClick={() => play([n])} aria-label={`String ${6-s}, ${f === null ? 'muted' : `fret ${f}, ${degree}`}`}>
            <span className="gt-mark">{f === null ? '×' : f || `○ ${degree}`}</span>
            <div>{Array.from({ length: 5 }, (_, j) => <span key={j}>
              {(f === first+j) && <b className={common.includes(n%12) ? 'gt-same' : ''}>{degree}</b>}
            </span>)}</div>
            <span className="gt-mark">{f !== null && prettyNote(noteName(n, useSharps(key)))}</span>
          </button>
        })}
      </div>
      <small>Tap a string · Blue = shared with next{fallback && ' · Auto shape'}</small>
    </>}
    <div className="gt-row gt-actions">
      <button className="btn" onClick={() => move((i + steps.length - 1) % steps.length)}>Previous</button>
      <button className="btn primary" onClick={() => play(notes)}>Strum</button>
      <button className="btn" onClick={() => move(next)}>Next</button>
    </div>
    <div className="gt-row">
      <button className="btn" onClick={() => running ? player.stop() : void player.play(song, settings)}>{running ? 'Stop band' : 'Play with band'}</button>
      {running ? <button className="btn" onClick={onClose}>Back to chart</button> : <small>{i + 1} of {steps.length}</small>}
    </div>
    {error && <span role="alert">Could not load guitar sounds.</span>}
  </div>
}
