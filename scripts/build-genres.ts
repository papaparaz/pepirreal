// Pepirreal: adds the chord charts of the public iReal Pro forum playlists collected by the
// ChoCo dataset (github.com/smashub/choco, partitions/ireal-pro/raw, CC BY 4.0) to
// public/data/genres.json (loaded after library.json), and makes one built-in "category" playlist per genre for the
// whole library (jazz, Brazilian, Latin, pop, rock…).
// Usage: bun scripts/build-genres.ts <path to choco/partitions/ireal-pro/raw>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildMeasures, parseMusic } from '../src/lib/chart'
import { findLinks, parseLink } from '../src/lib/ireal'
import { builtinId, type Library, type Row } from '../src/lib/library'
import { CATEGORIES, genreOf, type Hint } from '../src/lib/genres'

const OUT = 'public/data/library.json'
const GENRES = 'public/data/genres.json'
const raw = process.argv[2]
if (!raw) {
  console.log('usage: bun scripts/build-genres.ts <choco/partitions/ireal-pro/raw>')
  process.exit(1)
}

const lib = JSON.parse(readFileSync(OUT, 'utf8')) as Library
const songs: Row[] = []

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^the /, '').replace(/[^a-z0-9]+/g, ' ').trim()
const have = new Set(lib.songs.map((r) => norm(r[0]) + '|' + norm(r[1])))
const ids = new Set(lib.songs.map((r) => r[9]))
const hints = new Map<string, Hint>()
let bad = 0

function playable(music: string): boolean {
  try {
    const ms = buildMeasures(parseMusic(music))
    return ms.length > 0 && ms.length < 600 && ms.some((m) => m.chords.length > 0)
  } catch {
    return false
  }
}

function addFrom(text: string, hint: Hint) {
  for (const link of findLinks(text)) {
    let list
    try {
      list = parseLink(link).songs
    } catch {
      continue
    }
    for (const s of list) {
      if (!s.title.trim() || !s.music) continue
      const k = norm(s.title) + '|' + norm(s.composer)
      if (have.has(k)) continue
      if (!playable(s.music)) {
        bad++
        continue
      }
      have.add(k)
      const id = builtinId(s.title, s.composer, ids)
      songs.push([s.title.trim(), s.composer.trim(), s.style, s.key, s.transpose, s.music, s.groove, s.bpm, s.repeats, id] as Row)
      hints.set(id, hint)
    }
  }
}

const PLAYLIST_HINT: Record<string, Hint> = { blues: 'blues', brazilian: 'brazil', country: 'country', jazz: 'jazz', latin: 'latin', pop: 'pop' }
for (const f of readdirSync(join(raw, 'playlists')).sort()) addFrom(readFileSync(join(raw, 'playlists', f), 'utf8'), PLAYLIST_HINT[f.split('_')[0]] ?? 'other')
const FOLDER_HINT: Record<string, Hint> = { 'bluegrass-country': 'country', 'brazilian-latin': 'brazil', 'holiday-film-worship-classical-world': 'other', jazz: 'jazz', 'pop-rock-blues': 'pop' }
for (const d of readdirSync(join(raw, 'forum'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort())
  for (const f of readdirSync(join(raw, 'forum', d)).sort()) addFrom(readFileSync(join(raw, 'forum', d, f), 'utf8'), FOLDER_HINT[d] ?? 'other')

// one category playlist per genre, songs by title
const all = [...lib.songs, ...songs]
const byGenre = new Map<string, Row[]>()
for (const r of all) {
  if (r[1] === 'Exercise') continue
  const g = genreOf(r[2], r[6], hints.get(r[9]) ?? 'jazz')
  byGenre.set(g, [...(byGenre.get(g) ?? []), r])
}
const categories = []
for (const c of CATEGORIES) {
  const list = (byGenre.get(c.id) ?? []).sort((a, b) => a[0].localeCompare(b[0], 'es', { sensitivity: 'base' }))
  if (!list.length) continue
  categories.push({
    id: `cat-${c.id}`,
    name: c.name,
    note: c.note,
    about: ['Every chart in the library sorted by genre, from its style and the forum section it was shared in. The charts beyond the original library come from the public iReal Pro forum playlists as collected by the ChoCo dataset (chord changes only).'],
    sources: [{ label: 'ChoCo: Chord Corpus (CC BY 4.0)', url: 'https://github.com/smashub/choco' }, { label: 'iReal Pro forums', url: 'https://forums.irealpro.com/' }],
    songs: list.map((r) => r[9]),
  })
}
writeFileSync(GENRES, JSON.stringify({ v: 1, songs, categories }))
console.log(`added ${songs.length} songs (${bad} unreadable skipped), library ${all.length}`)
for (const c of categories) console.log(c.name, c.songs.length)
