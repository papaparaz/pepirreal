import { expect, test } from 'bun:test'
import { genreOf } from './genres'

test('genres come from the style, then the groove, then the collection', () => {
  expect(genreOf('Medium Swing', '')).toBe('jazz')
  expect(genreOf('Bossa Nova', '')).toBe('brazil')
  expect(genreOf('Bolero', '')).toBe('latin')
  expect(genreOf('Rock Pop', '')).toBe('rock')
  expect(genreOf('Pop', '')).toBe('pop')
  expect(genreOf('Funk', '')).toBe('funk')
  expect(genreOf('Shuffle', '')).toBe('blues')
  expect(genreOf('Bluegrass', '')).toBe('country')
  expect(genreOf('Rumba Flamenca', '')).toBe('flamenco')
  expect(genreOf('Gypsy Swing', '')).toBe('jazz')
  expect(genreOf('Ballad', '', 'brazil')).toBe('brazil')
  expect(genreOf('Ballad', '', 'jazz')).toBe('jazz')
  expect(genreOf('Moderately', 'Latin-Brazil: Samba', 'pop')).toBe('brazil')
})
