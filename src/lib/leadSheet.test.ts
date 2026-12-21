import { describe, expect, test } from 'bun:test'
import { chordKind } from './leadSheet'

describe('chord kinds for the lead sheet', () => {
  test('common qualities', () => {
    expect(chordKind('-7').kind).toBe('minor-seventh')
    expect(chordKind('^7').kind).toBe('major-seventh')
    expect(chordKind('7').kind).toBe('dominant')
    expect(chordKind('h7').kind).toBe('half-diminished')
    expect(chordKind('o7').kind).toBe('diminished-seventh')
    expect(chordKind('').kind).toBe('major')
    expect(chordKind('-').kind).toBe('minor')
    expect(chordKind('-^7').kind).toBe('major-minor')
  })
  test('alterations become degrees', () => {
    expect(chordKind('7b9')).toEqual({ kind: 'dominant', degrees: [{ value: 9, alter: -1, type: 'add' }] })
    expect(chordKind('^7#11').degrees).toEqual([{ value: 11, alter: 1, type: 'add' }])
    expect(chordKind('7#5').degrees).toEqual([{ value: 5, alter: 1, type: 'alter' }])
  })
})
