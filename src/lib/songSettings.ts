// Pepirreal: the settings a song plays with, from what was saved for that song,
// the settings chosen for every song at once and the song's own chart.
import { effectiveTempo, type PlaySettings } from '../audio/engine'
import type { Song } from './ireal'

/** settings applied to every song that has none of its own saved */
export interface GlobalSongSettings {
  /** style id for every song ('' = each song's own style) */
  style: string
  /** tempo as a percentage of each song's own tempo (100 = as written) */
  tempoPercent: number
  /** a fixed tempo for every song (0 = off); wins over tempoPercent */
  tempoFixed: number
  /** choruses for every song (0 = each song's own) */
  repeats: number
  /** semitones added to every song's key */
  transpose: number
}

export const DEFAULT_GLOBAL: GlobalSongSettings = { style: '', tempoPercent: 100, tempoFixed: 0, repeats: 0, transpose: 0 }

export function mergeGlobal(saved: Partial<GlobalSongSettings> | undefined): GlobalSongSettings {
  const g = { ...DEFAULT_GLOBAL, ...saved }
  const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d)
  return {
    style: typeof g.style === 'string' ? g.style : '',
    tempoPercent: num(g.tempoPercent, 25, 300, 100),
    tempoFixed: g.tempoFixed ? num(g.tempoFixed, 30, 400, 0) : 0,
    repeats: num(g.repeats, 0, 99, 0),
    transpose: num(g.transpose, -11, 11, 0),
  }
}

export function isGlobalActive(g: GlobalSongSettings | undefined): boolean {
  return !!g && (!!g.style || g.tempoPercent !== 100 || !!g.tempoFixed || !!g.repeats || !!g.transpose)
}

export interface SavedSongSettings {
  tempo?: number
  transpose?: number
  style?: string
  repeats?: number
}

export function songSettings(song: Song | undefined, saved: SavedSongSettings | undefined, play: PlaySettings, global?: GlobalSongSettings) {
  const g = global ?? DEFAULT_GLOBAL
  const style = saved?.style ?? g.style ?? ''
  let tempo = saved?.tempo ?? 0
  if (!tempo && g.tempoFixed) tempo = g.tempoFixed
  else if (!tempo && song && g.tempoPercent !== 100) {
    const base = effectiveTempo(song, { ...play, tempo: 0, style })
    tempo = Math.min(400, Math.max(30, Math.round((base * g.tempoPercent) / 100)))
  }
  return {
    tempo,
    transpose: saved?.transpose ?? (song?.transpose ?? 0) + g.transpose,
    style,
    repeats: saved?.repeats ?? (g.repeats || song?.repeats || play.repeats || 3),
  }
}
