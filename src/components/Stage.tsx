import { songSettings } from '../lib/songSettings'
import { useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_SETTINGS, effectiveTempo, player } from '../audio/engine'
import { buildMeasures, parseMusic } from '../lib/chart'
import type { BandSession } from '../lib/bandLink'
import { instrumentShift, prettyKey, transposeKey } from '../lib/chords'
import { useStore } from '../state/store'
import { ChartView } from './ChartView'
import { usePlayerState } from './PlayerPanel'
import { usePracticeTracking } from './PracticeLog'
import { useKeepAwake } from './Practice'

export function Stage({session,start=0,save}:{session:BandSession;start?:number;save?:()=>Promise<void>}) {
  const [index,show]=useState(start)
  const {songs,settings}=session
  const song=songs[index]
  const prefs=useStore(s=>s.prefs)
  const [saving,setSaving]=useState(false)
  const local=useStore(s=>s.user.songPrefs[song.id])
  const config=settings??(save?{...DEFAULT_SETTINGS,transpose:song.transpose,repeats:song.repeats}:{...prefs.play,...songSettings(song,local,prefs.play,prefs.global),loop:null})
  usePracticeTracking(save?undefined:song,config)
  const ps=usePlayerState()
  const scroll=useRef<HTMLDivElement>(null)
  useKeepAwake(true)
  useEffect(()=>{
    scroll.current?.scrollTo(0,0)
    function key(e:KeyboardEvent){
      if(e.target instanceof HTMLSelectElement || e.altKey || e.ctrlKey || e.metaKey)return
      if(e.key==='ArrowRight'||e.key==='ArrowLeft')show(i=>Math.max(0,Math.min(songs.length-1,i+(e.key==='ArrowRight'?1:-1))))
    }
    window.addEventListener('keydown',key)
    return ()=>{window.removeEventListener('keydown',key); player.stop()}
  },[index,songs.length])
  // Follow the music only when a new row is outside the visible score.
  const lastRow = useRef<Element | null>(null)
  const activeCell = ps.v?.cell
  const measures = useMemo(() => buildMeasures(parseMusic(song.music)), [song.music])
  const measure = measures[ps.v?.measure ?? -1]
  useEffect(() => {
    if (activeCell == null && !measure) {
      lastRow.current = null
      return
    }
    const score = scroll.current
    const row = score?.querySelector('.cell.active, .cell.in-measure')?.closest('.row')
    if (!score || !row || row === lastRow.current) return
    lastRow.current = row
    if (score.scrollHeight <= score.clientHeight) return
    const viewport = score.getBoundingClientRect()
    const line = row.getBoundingClientRect()
    if (line.top < viewport.top || line.bottom > viewport.bottom) {
      score.scrollTop += line.top - viewport.top - line.height * 0.4
    }
  }, [activeCell, measure])
  const part=(ps.v?.transpose??config.transpose)+instrumentShift(prefs.instrument)
  const running=ps.playing||ps.loading
  return <section className="stage">
    <header><select aria-label="Setlist song" value={index} onChange={e=>show(Number(e.target.value))}>{songs.map((s,i)=><option key={i} value={i}>{i+1}. {s.title}</option>)}</select>
      <div className="stage-meta">
        <span>{song.composer}</span>
        <strong>{index + 1} / {songs.length} · {prettyKey(transposeKey(song.key,part))} · {ps.v?.tempo ?? effectiveTempo(song,config)} bpm{config.loop && ` · Bars ${config.loop[0]+1}–${config.loop[1]+1}`}</strong>
      </div>
      {save&&<button disabled={saving} onClick={async()=>{setSaving(true);try{await save()}finally{setSaving(false)}}}>Save a copy</button>}
    </header>
    <div className="stage-score" ref={scroll}><ChartView key={index} song={song} transpose={part} notation={prefs.notation} showAlt={prefs.showAlt} names={prefs.chordNames} spelling={prefs.spelling} activeCell={activeCell??null} activeMeasure={measure ? [measure.cellStart, measure.cellEnd] : null}/></div>
    <footer>{songs.length>1&&<button disabled={!index} onClick={()=>show(index-1)}>‹ Previous</button>}
    <button className="stage-play" onClick={()=>running?player.stop():void player.play(song,config)}>{running?'Stop':'Play'}</button>
    {songs.length>1&&<button disabled={index===songs.length-1} onClick={()=>show(index+1)}>Next ›</button>}</footer>
  </section>
}
