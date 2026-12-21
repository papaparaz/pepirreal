import { appUrl } from '../lib/nativeLinks'
import { getState } from '../state/store'
import { useMemo, useState } from 'react'
import { DEFAULT_SETTINGS, effectiveTempo, resolveStyle } from '../audio/engine'
import { bandHash, type BandSession } from '../lib/bandLink'
import { prettyKey, transposeKey } from '../lib/chords'
import './BandLinks.css'

export { readBandLink } from '../lib/bandLink'

export function BandLinks({ songs, name, settings }: BandSession) {
  const [status, setStatus] = useState('')
  const title = name.trim() || (songs.length === 1 ? songs[0].title : 'Setlist')
  const { url, error } = useMemo(() => {
    try {
      return { url: `${appUrl()}${bandHash({ songs, name: title, settings }, getState().builtin)}` }
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Could not create a link.' }
    }
  }, [songs, title, settings])
  const loop = settings?.loop
  const share = async (native: boolean) => {
    if (!url) return
    setStatus('')
    try {
      if (native) await navigator.share({ title, url })
      else {
        await navigator.clipboard.writeText(url)
        setStatus('Link copied')
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setStatus('Select and copy the link below.')
    }
  }
  return (
    <div className="band-links">
      <div>
        <div className="band-kind">{settings ? 'Practice session' : `Setlist · ${songs.length} ${songs.length === 1 ? 'song' : 'songs'}`}</div>
        <strong>{title}</strong>
      </div>
      {!error && <>
        <ol>
          {songs.map((song, i) => (
            <li key={i}>
              <span>{i + 1}</span>
              <bdi>{song.title}</bdi>
              <b>{prettyKey(transposeKey(song.key || 'C', settings?.transpose ?? song.transpose))}</b>
              <span>{effectiveTempo(song, settings ?? DEFAULT_SETTINGS)} bpm</span>
            </li>
          ))}
        </ol>
        {settings && <div className="band-detail">
          {resolveStyle(songs[0], settings).name} · {loop ? `Loop ${Math.min(...loop) + 1}–${Math.max(...loop) + 1}` : settings.repeats ? `${settings.repeats}×` : 'Repeat until stopped'} · Current mix & practice settings
        </div>}
        <div>Anyone with the link can play or save a copy. No sign-in needed. Opening it won’t change their library or settings.</div>
        <div className="band-actions">
          {typeof navigator.share === 'function' && <button className="btn" type="button" onClick={() => share(true)}>Share…</button>}
          <button type="button" className="btn primary" onClick={() => share(false)}>Copy link</button>
        </div>
        {url && url.length > 2000 && <div className="band-detail">Some messaging apps cut long links short. If this happens, send fewer songs at a time.</div>}
      </>}
      <div role="status">{error || status}</div>
      {status.startsWith('Select') && <input readOnly aria-label="Band link" value={url} onFocus={e => e.currentTarget.select()} />}
    </div>
  )
}
