import { useMemo, useState } from 'react'
import type { PlaySettings } from '../audio/engine'
import { chordLabel, chordTones, noteName, pitchClass, prettyKey, prettyNote, transposeKey, useSharps, type Chord } from '../lib/chords'
import { harmonicMap } from '../lib/harmony'
import type { Song } from '../lib/ireal'
import './HarmonyLab.css'

export { matchingProgression } from '../lib/harmony'

function guides(c: Chord) {
  const { third, seventh } = chordTones(c.quality)
  const sharp = useSharps(c.root + (third === 3 ? '-' : ''))
  return [third, seventh].map(n => n === null ? '—' : prettyNote(noteName(pitchClass(c.root) + n, sharp))).join(' · ')
}

interface Props {
  song: Song
  settings: PlaySettings
  onLoop: (first: number, last: number) => void
  onClose: () => void
}

export function HarmonyLab({ song, settings, onLoop }: Props) {
  const { notes, passages } = useMemo(() => harmonicMap(song, settings.transpose), [song, settings.transpose])
  const [selected, select] = useState(0)
  if (!notes.length) return <p>No chords to analyze.</p>
  const key = prettyKey(transposeKey(song.key, settings.transpose))
  const rows = passages.length ? passages : notes.map(n => ({ ...n, label: 'Chord study' }))
  return <div className="harmony-lab">
    <div className="hl-header"><strong>Harmonic map</strong> · {key} concert</div>
    {rows.map(({ first, last, label }, i) => {
      const passage = notes.filter(n => n.first <= last && n.last >= first)
      const bars = first === last ? `${first+1}` : `${first+1}–${last+1}`
      return <div className="hl-row" key={i}>
        <button className="hl-passage" aria-expanded={selected === i} onClick={() => select(selected === i ? -1 : i)}>
          <span>{bars}</span><strong>{label}</strong>
          <span>{passage.map(n => chordLabel(n.chord)).join('  ·  ')}</span>
        </button>
        {selected === i && <div className="hl-study">
          <span>Play only the 3rd and 7th</span>
          <div className="hl-tones">{passage.map(({ chord }, j) => <div key={j}>
            <strong>{chordLabel(chord)}</strong><br />{guides(chord)}
          </div>)}</div>
          <button onClick={() => onLoop(first, last)}>Loop {first === last ? 'bar' : 'bars'} {bars}</button>
        </div>}
      </div>
    })}
  </div>
}
