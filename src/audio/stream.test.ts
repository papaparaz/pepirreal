import { expect, test } from 'bun:test'
import { streamSounds } from './stream'

test('opening waits for simultaneous notes, not the tail, even with out-of-order decodes', async () => {
  const release: (() => void)[] = []
  const jobs = [0, 2, 2, 9, 12].map(time => ({ time, load: () => new Promise<void>(resolve => release.push(resolve)) }))
  let horizon = 0
  const stream = streamSounds(jobs, 2, () => true, (_, until) => { horizon = until })
  release[0]()
  release[2]()
  release[4]()
  await Promise.resolve()
  expect(horizon).toBe(2)
  release[1]()
  await stream.playable
  expect(horizon).toBe(9)
  release[3]()
  await stream.complete
  expect(horizon).toBe(Infinity)
})

test('stopping abandons queued sounds and releases the startup wait', async () => {
  let count = 0
  let active = true
  const jobs = Array.from({ length: 20 }, (_, time) => ({ time, load: async () => { count++ } }))
  const stream = streamSounds(jobs, Infinity, () => active, () => {})
  active = false
  await stream.playable
  expect(count).toBe(8)
})
