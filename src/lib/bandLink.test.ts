import { expect, test } from 'bun:test'
import { DEFAULT_SETTINGS, type PlaySettings } from '../audio/engine'
import { bandHash, readBandLink } from './bandLink'

const song = { id: 'private', playlists: ['Personal'], title: 'Café 🎹', composer: 'José', key: 'Bb-', style: 'Swing', transpose: -2, groove: '', bpm: 142, music: '[C   |G7   Z', repeats: 2 }
const set = { name: 'Jam', songs: [song] }

test('ordered custom charts without library metadata or deduplication', () => {
  const hash = bandHash({ ...set, songs: [song, { ...song, bpm: 110 }, song] })
  expect(hash).toMatch(/^#band=[\w.-]+$/)
  const session = readBandLink(hash)!
  expect(session.settings).toBeUndefined()
  expect(session.songs.map(s => s.bpm)).toEqual([142, 110, 142])
  expect(new Set(session.songs.map(s => s.id)).size).toBe(3)
  expect(session.songs[0]).toEqual({ ...song, id: expect.stringMatching(/^shared-/), playlists: undefined })
})

test('practice loop, mix and tempo ramp survive a round trip', () => {
  const settings: PlaySettings = { ...DEFAULT_SETTINGS, loop: [1, 0], instruments: { ...DEFAULT_SETTINGS.instruments, bass: 'off' }, practiceTempo: 5, repeats: 0 }
  expect(readBandLink(bandHash({ ...set, settings }))?.settings).toEqual(settings)
})

test('rejects broken, oversized and invalid sessions', () => {
  const hash = bandHash(set)
  for (const bad of [hash.slice(0, -1), hash + 'a', '#band=1.a.%', '#band=' + 'x'.repeat(8000)]) expect(readBandLink(bad)).toBeNull()
  for (const patch of [{ master: 4 }, { repeats: -2 }, { loop: [0, 2] }, { style: 'constructor' }, { volumes: {} }]) {
    expect(() => bandHash({ ...set, settings: { ...DEFAULT_SETTINGS, ...patch } as PlaySettings })).toThrow()
  }
  expect(() => bandHash({ ...set, songs: Array(65).fill(song) })).toThrow()
})

test('short built-in links retain order and current keys without replacing edits', () => {
  const library = [{ ...song,id:'b1' }]
  const first = { ...library[0],transpose:3 }
  const second = { ...library[0],music:'[F   |A7   Z' }
  const hash = bandHash({ ...set,songs:[first,second] },library)
  expect(readBandLink(hash,library)?.songs.map(s=>[s.music,s.transpose])).toEqual([[first.music,3],[second.music,-2]])
  expect(readBandLink(hash,[])).toBeNull()
})

test('practice overrides stay separate from the chart defaults for Reset', () => {
  const settings = { ...DEFAULT_SETTINGS, tempo: 88, transpose: 3, repeats: 5 }
  const saved = readBandLink(bandHash({ ...set, settings }))!
  expect(saved.settings).toMatchObject({ tempo: 88, transpose: 3, repeats: 5 })
  expect(saved.songs[0]).toMatchObject({ bpm: 142, transpose: -2, repeats: 2 })
})
