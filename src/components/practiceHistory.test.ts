import { expect, test } from 'bun:test'
import { buildPerformance, DEFAULT_SETTINGS } from '../audio/engine'
import { day, decode, playback, update, week } from './practiceHistory'

const song = { id: 'test', title: 'Test', composer: '', style: '', key: 'C', transpose: 0, music: '[C   |G   Z', groove: '', bpm: 120, repeats: 2 }
const settings = { ...DEFAULT_SETTINGS, tempo: 120, repeats: 2, practiceTranspose: 2, practiceTempo: 10 }

test('audio clock excludes intro and ending; checkpoints do not double count', () => {
  const perf = buildPerformance(song, { ...settings, intro: true })
  const sample = playback(perf, song.key)
  const start = perf.visuals.find(v => v.order === 0)!.time
  expect(sample(start)).toBeNull()
  expect(sample(start + 1)).toMatchObject({ seconds: 1, choruses: 0 })
  expect(sample(start + 1)).toBeNull()
  const rest = sample(perf.duration)!
  expect(rest).toMatchObject({ choruses: 2, tempo: 130, keys: ['C', 'D'] })
  expect(rest.seconds).toBeCloseTo(3 + 480 / 130)
  expect(sample(perf.duration)).toBeNull()
})

test('seek past first bar and selected loops do not inflate full choruses', () => {
  expect(playback(buildPerformance(song, settings, 1), 'C')(60)?.choruses).toBe(1)
  expect(playback(buildPerformance(song, { ...settings, loop: [0, 0] }), 'C')(60)?.choruses).toBe(0)
})

test('repertoire persists separately from rolling week', () => {
  const now = new Date(2026, 2, 12).getTime()
  const delta = { seconds: 20, tempo: 120, keys: ['C'], choruses: 1 }
  const entries = update(update([], 'x', delta, now), 'x', 'Comfortable')
  expect(decode(JSON.stringify(entries))).toEqual(entries)
  expect(week(entries, day(now) + 6)).toEqual({ tunes: 1, seconds: 20, choruses: 1 })
  expect(week(entries, day(now) + 7).seconds).toBe(0)
  expect(decode('broken')).toEqual([])
})
