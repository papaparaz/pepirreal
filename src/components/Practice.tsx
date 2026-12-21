import { songSettings } from '../lib/songSettings'
import { useEffect, useState } from 'react'
import { effectiveTempo, player, type PlaySettings } from '../audio/engine'
import { prettyKey, transposeKey, type Instrument } from '../lib/chords'
import type { Song } from '../lib/ireal'
import { setPrefs, useStore, type AppPrefs } from '../state/store'
import './practice.css'

export const tools = {
  practice: 'Practice', presets: 'Set up your band', history: 'Practice history', harmony: 'Harmony', guitar: 'Guitar voicings',
  sheets: 'Sheet music', melody: 'Melody', band: 'Share with the band', stage: 'Setlist', find: 'Find a progression', news: 'Changelog',
}
export type Tool = keyof typeof tools
const feedback = 'https://github.com/ytkimirti/jazzbook/issues/new?title=Feedback%3A%20&body=I%20was%20trying%20to%E2%80%A6%0A%0A'
export function PracticeMenu({open, share}: {open:(t:Tool)=>void;share:()=>void}) {
  return <div className="practice-choices">
    {([['presets','Instrument, written key and backing'],['history','Time, tempo and repertoire'],['harmony','Explore cadences and guide tones'],['guitar','Connect shapes across the fretboard'],['melody','Hear and read the melody from a MusicXML score'],['sheets','Play along with your PDF or image'],['band','Send this practice setup'],['stage','Read without distractions'],['find','Search the library by chord sequence']] as const).map(([id,label])=>
      <button key={id} onClick={()=>id==='band'?share():open(id)}><span>{id==='stage'?'Performance mode':id==='band'?'Share practice session':tools[id]}<small>{label}</small></span>›</button>)}
    <PracticeFooter open={open}/>
  </div>
}
function PracticeFooter({open}:{open:(t:Tool)=>void}) {
  return <div className="practice-footer"><a href={feedback} target="_blank" rel="noreferrer" title="Open a GitHub issue draft">Feedback ↗</a><button onClick={()=>open('news')}>{tools.news}</button></div>
}
export function QuickStart({recent, songs, start, open}: {recent:string[];songs:Song[];start:(song:Song,play:boolean)=>void;open:(t:Tool)=>void}) {
  const user=useStore(s=>s.user)
  const play=useStore(s=>s.prefs.play)
  const global=useStore(s=>s.prefs.global)
  const continuing=recent.map(id=>songs.find(s=>s.id===id)).filter((s):s is Song=>!!s).slice(0,3)
  const choices = [...continuing]
  for(const name of ['Autumn Leaves','Blue Bossa','All The Things You Are']) {
    const s=songs.find(s=>s.title.toLowerCase()===name.toLowerCase())
    if(s && choices.length<3 && !choices.includes(s))choices.push(s)
  }
  return <section className="quick-start" aria-label="Practice">
    <header><h2>{continuing.length?'Continue practicing':'Play along'}</h2><button onClick={()=>open('history')}>History</button></header>
    <div className="quick-songs">{choices.map((s,i)=>{
      const p=songSettings(s,user.songPrefs[s.id],play,global)
      return <div key={s.id}><button className="qs-play" aria-label={`Play ${s.title}`} onClick={()=>start(s,true)}><svg viewBox="0 0 24 24" width="19"><path d="M7 4v16l13-8z"/></svg></button>
      <button className="qs-title" onClick={()=>start(s,false)}><strong>{s.title}</strong><small>{prettyKey(transposeKey(s.key,p.transpose))} · {effectiveTempo(s,{...play,tempo:p.tempo,style:p.style})} bpm{!continuing[i] && ` · ${s.style}`}</small></button></div>
    })}</div>
    <div className="quick-actions"><button onClick={()=>open('presets')}>I play…</button><button onClick={()=>open('find')}>Find by chords</button><PracticeFooter open={open}/></div>
  </section>
}

const mixes = ['Full band','Bass & drums','Walking bass','Clicks on 2 & 4','Chords only','Trade fours','No backing','No bass','No drums'] as const
type Mix=typeof mixes[number]
const parts:[string,Mix,Instrument,AppPrefs['diagrams']][]=[
  ['Guitar','Bass & drums','C','guitar'],['Piano','Bass & drums','C','off'],['Bass','No bass','C','off'],['Drums','No drums','C','off'],['Vocals','Full band','C','off'],['Trumpet / tenor sax','Full band','Bb','off'],['Alto / bari sax','Full band','Eb','off'],['French horn','Full band','F','off'],['Concert pitch','Full band','C','off']]
export function mixSettings(mix:Mix):Partial<PlaySettings> {
  const off=mix==='No backing'||mix==='Clicks on 2 & 4'
  const comp=off||mix==='Bass & drums'||mix==='Walking bass'
  return {instruments:{chords:comp?'off':'',pad:comp?'off':'',bass:off||mix==='No bass'||mix==='Chords only'?'off':'',drums:off||mix==='No drums'||mix==='Chords only'||mix==='Walking bass'?'off':'',melody:''},trade4:mix==='Trade fours',metronome:mix==='Clicks on 2 & 4',clickBackbeat:mix==='Clicks on 2 & 4',twoFeel:false,arrange:mix==='Trade fours'||mix==='Full band'}
}
export function Presets({done}:{done:(text:string)=>void}) {
  const [part,setPart]=useState<typeof parts[number]>()
  const [mix,setMix]=useState<Mix>()
  return <div className="band-preset"><h4>I play</h4><div>{parts.map(p=><button key={p[0]} aria-pressed={p===part} onClick={()=>{setPart(p);setMix(p[1])}}>{p[0]}</button>)}</div>
    <h4>Backing</h4><div>{mixes.map(m=><button key={m} aria-pressed={mix===m} onClick={()=>setMix(m)}>{m}</button>)}</div>
    <p className="muted">{part?`${part[2].replace('b','♭')} part${part[3]==='guitar'?' with guitar diagrams':''}. `:'Keeps your current written part. '}Applies across songs. Fine-tune levels in the player.</p>
    <button className="btn primary big" disabled={!mix} onClick={()=>{
      if(!mix)return
      player.stop()
      setPrefs(p=>({...p,...(part?{instrument:part[2],diagrams:part[3]}:{}),play:{...p.play,...mixSettings(mix)}}))
      done(`${part?part[0]+' · ':''}${mix}`)
    }}>Use this setup</button>
  </div>
}

export function useKeepAwake(active:boolean) {
  useEffect(()=>{
    if(!active || !navigator.wakeLock)return
    let live=true, lock:WakeLockSentinel|undefined
    async function acquire(){
      if(document.hidden||lock && !lock.released)return
      try {
        const acquired=await navigator.wakeLock.request('screen')
        if(!live)void acquired.release()
        else lock=acquired
      } catch { /* OS policy or power saver */ }
    }
    void acquire()
    document.addEventListener('visibilitychange',acquire)
    return ()=>{live=false;document.removeEventListener('visibilitychange',acquire);void lock?.release()}
  },[active])
}
