import { test, expect } from 'bun:test'
import { MAJOR_KEYS, pitchClass } from './chords'
import { compingColors, frettedNotes, GUITAR, guitarPath, shellFretting } from './guitar'

test('major sevenths across the neck keep guide tones and drop spacing', () => {
  const chords = MAJOR_KEYS.map(root => ({ root, quality: '^7' }))
  for (const mode of ['shell', 'drop2', 'drop3', 'rootless'] as const) {
    guitarPath(chords, mode, 5, true).forEach(({ frets, fallback }, i) => {
      expect(fallback).toBe(false)
      const notes = frettedNotes(frets, GUITAR)
      const tones = notes.map(n => (n - pitchClass(chords[i].root)) % 12)
      expect(tones).toContain(4)
      expect(tones).toContain(11)
      if (mode === 'rootless') expect(tones).not.toContain(0)
      else if (mode === 'shell') expect(notes).toHaveLength(3)
      else expect(notes[mode === 'drop2' ? 2 : 1] - notes[0]).toBeLessThan(12)
    })
  }
  expect(shellFretting(chords[0], 2)).not.toEqual(shellFretting(chords[0], 10))
})

test('Autumn Leaves: distinguish a major resolution from a minor one, preserving specific symbols', () => {
  const f = { root: 'F', quality: '7' }
  expect(compingColors(f, { root: 'Bb', quality: '^7' })).toEqual(['13', '9', '7'])
  expect(compingColors({ root: 'D', quality: '7' }, { root: 'G', quality: '-' })).toEqual(['7b13', '7b9', '7'])
  expect(compingColors({ ...f, bass: 'A' })).toEqual(['7'])
  for (const quality of ['7alt', '7#9', '7sus', 'h7', 'o7', '9#11']) expect(compingColors({ ...f, quality })).toEqual([quality])
  const f13 = [{ ...f, quality: '13' }]
  expect(guitarPath(f13, 'extended', 3, true)[0].frets).toEqual([1, null, 1, 2, 3, null])
  expect(guitarPath(f13, 'rootless', 3, true)[0].frets).toEqual([null, null, 1, 2, 3, 3])
})

test('comping choices sound both guide tones and the selected tension across twelve keys', () => {
  const colors = { '13': [4, 10, 9], '9': [4, 10, 2], '7b13': [4, 10, 8], '7b9': [4, 10, 1],
    '-9': [3, 10, 2], '-11': [3, 10, 5], '^9': [4, 11, 2], '^13': [4, 11, 9] }
  for (const [quality, required] of Object.entries(colors)) {
    const chords = MAJOR_KEYS.map(root => ({ root, quality }))
    for (const mode of ['extended', 'rootless'] as const) {
      guitarPath(chords, mode, 3, true).forEach(({ frets, fallback }, i) => {
        expect(fallback).toBe(false)
        const tones = frettedNotes(frets, GUITAR).map(n => (n - pitchClass(chords[i].root)) % 12)
        expect(tones.includes(0)).toBe(mode === 'extended')
        for (const note of required) expect(tones).toContain(note)
        const hand = frets.filter((f): f is number => f !== null)
        expect(Math.max(...hand) - Math.min(...hand)).toBeLessThanOrEqual(4)
      })
    }
  }
})
