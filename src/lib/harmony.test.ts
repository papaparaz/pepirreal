import { expect, test } from 'bun:test'
import { harmonicMap, matchingProgression } from './harmony'
import type { Song } from './ireal'
import type { Library } from './library'

const lib: Library = await Bun.file(new URL('../../public/data/library.json', import.meta.url)).json()
function tune(name: string): Song {
  const [title,composer,style,key,transpose,music,groove,bpm,repeats,id] = lib.songs.find(s => s[0] === name)!
  return { title,composer,style,key,transpose,music,groove,bpm,repeats,id }
}

test('Autumn Leaves: relative keys and descending substitute', () => {
  const song = tune('Autumn Leaves')
  const rows = harmonicMap(song).passages
  expect(rows.slice(0,2)).toEqual([
    { first:0, last:2, label:'ii – V – I · B♭' }, { first:4, last:7, label:'iiø – V – i · Gm' },
  ])
  expect(rows.some(r => r.label.includes('tritone sub → Fm'))).toBe(true)
  expect(matchingProgression(song,'Cm7 F7 Bbmaj7')).toBe(true)
  expect(matchingProgression(song,'ii-V-I')).toBe(true)
})
test('Blue Bossa: four bars of Db, held bars and altered V', () => {
  const song = tune('Blue Bossa')
  expect(harmonicMap(song).passages[1]).toEqual({ first:8, last:11, label:'ii – V – I · D♭' })
  expect(matchingProgression(song,'Dm7b5 G7 Cm7')).toBe(true)
  expect(matchingProgression(song,'iiø V i')).toBe(true)
  expect(matchingProgression(song,'Dm7 G7 Cmaj7')).toBe(false)
})
test('All The Things You Are: half diminished ii into major', () => {
  const rows = harmonicMap(tune('All The Things You Are')).passages
  expect(rows).toContainEqual({ first:20, last:22, label:'iiø – V – I · E' })
  expect(rows.some(r => r.label.includes('Secondary dominant → F−7'))).toBe(true)
})
