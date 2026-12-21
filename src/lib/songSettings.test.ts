import { expect, test } from 'bun:test'
import { DEFAULT_SETTINGS } from '../audio/engine'
import type { Song } from './ireal'
import { DEFAULT_GLOBAL, mergeGlobal, songSettings } from './songSettings'

const song: Song = { id: 's', title: 'T', composer: '', style: 'Medium Swing', key: 'C', transpose: 0, music: '', groove: '', bpm: 160, repeats: 0 }

test('each song plays its own settings by default', () => {
  expect(songSettings(song, undefined, DEFAULT_SETTINGS, DEFAULT_GLOBAL)).toEqual({ tempo: 0, transpose: 0, style: '', repeats: 3 })
})

test('settings for all songs apply where a song has none saved', () => {
  const g = mergeGlobal({ style: 'Latin-Brazil: Bossa Acoustic', tempoPercent: 75, repeats: 5, transpose: 2 })
  expect(songSettings(song, undefined, DEFAULT_SETTINGS, g)).toEqual({ tempo: 120, transpose: 2, style: 'Latin-Brazil: Bossa Acoustic', repeats: 5 })
  expect(songSettings(song, { tempo: 200, style: '' }, DEFAULT_SETTINGS, g)).toEqual({ tempo: 200, transpose: 2, style: '', repeats: 5 })
  expect(songSettings(song, undefined, DEFAULT_SETTINGS, mergeGlobal({ tempoFixed: 90, tempoPercent: 50 })).tempo).toBe(90)
})

test('stored settings are cleaned up', () => {
  expect(mergeGlobal(undefined)).toEqual(DEFAULT_GLOBAL)
  expect(mergeGlobal({ tempoPercent: 9999, transpose: 40, repeats: -3 } as never)).toEqual({ ...DEFAULT_GLOBAL, tempoPercent: 300, transpose: 11, repeats: 0 })
})
