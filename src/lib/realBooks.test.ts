import { describe, expect, test } from 'bun:test'
import { guessBook, normTitle, type IndexBook } from './realBooks'

const books: IndexBook[] = [
  { id: 'realbk1_c', title: 'The Real Book - Volume 1 (Sixth Edition)', key: 'C', pages: 461, offset: -1 },
  { id: 'realbk1_bb', title: 'The Real Book - Volume 1 (Sixth Edition) (Bb Version)', key: 'Bb', pages: 459, offset: -1 },
  { id: 'realbk2_c', title: 'The Real Book - Volume 2', key: 'C', pages: 422, offset: 7 },
  { id: 'newreal3_eb', title: 'The New Real Book - Volume 3 (Eb Version)', key: 'Eb', pages: 339, offset: -32 },
  { id: 'realbk1_old', title: 'The Real Book, Volume 1 (old edition)', key: 'C', offset: 0, edition: 'old' },
]

describe('real books', () => {
  test('titles match without articles, accents or punctuation', () => {
    expect(normTitle('The Girl From Ipanema')).toBe(normTitle('Girl from Ipanema, The'))
    expect(normTitle("Ain't Misbehavin'")).toBe(normTitle('Aint Misbehavin'))
    expect(normTitle('Corcovado (Quiet Nights)')).toBe(normTitle('Corcovado'))
  })
  test('the book of a PDF from its name and pages', () => {
    expect(guessBook('REALBK2.PDF', 422, books)).toBe('realbk2_c')
    expect(guessBook('RealBk1_C.pdf', 461, books)).toBe('realbk1_c')
    expect(guessBook('REALBK1.PDF', 512, books)).toBe('realbk1_old')
    expect(guessBook('The Real Book Vol 1 Bb.pdf', 459, books)).toBe('realbk1_bb')
    expect(guessBook('New Real Book 3 Eb.pdf', 339, books)).toBe('newreal3_eb')
    expect(guessBook('Partitura.pdf', 3, books)).toBe('')
  })
})
