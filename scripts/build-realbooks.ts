// Pepirreal: builds public/data/realbooks.json, an index of tune → book page for the Real Book,
// New Real Book and other fake books, so a user's own PDF of a book opens at the right page.
// It holds titles and page numbers only, no music. Sources:
//  - the Master Index for Real and Fake Books (github.com/Rafael-Bira/real-books-master-index):
//    Index_C.html, Index_Bb.html, Index_Eb.html
//  - the older Real Book vol. 1-3 index (github.com/dPenedo/real_book_finder): real-book-N.json
// usage: bun scripts/build-realbooks.ts <master-index dir> <real_book_finder dir>
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const [master, older] = process.argv.slice(2)
if (!master || !older) throw new Error('usage: bun scripts/build-realbooks.ts <master dir> <finder dir>')

interface Book { id: string; title: string; key: 'C' | 'Bb' | 'Eb'; pages?: number; offset: number; edition?: string }
const books: Book[] = []
const tunes: [string, number, number][] = [] // title, book, page printed in the book

const readme = readFileSync(`${master}/README.md`, 'utf8')
const meta = new Map<string, { title: string; pages: number }>()
for (const m of readme.matchAll(/\|\s*_(.+?)_\s*\|\s*`([^`]+)\.pdf`\s*\|\s*(\d+)\s*\|/g)) meta.set(m[2].toLowerCase(), { title: m[1], pages: Number(m[3]) })

const nice = (t: string) => t.replace(/^(.*), (The|A)\b(.*)$/, '$2 $1$3').replace(/\s+/g, ' ').trim()
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')

for (const key of ['C', 'Bb', 'Eb'] as const) {
  const file = `${master}/Index_${key}.html`
  if (!existsSync(file)) continue
  const html = readFileSync(file, 'utf8')
  const rows = [...html.matchAll(/<tr><td><a href="\.\/([^"#]+)\.pdf#page=(\d+)">(.*?)<\/a><\/td><td>.*?<\/td><td>(\d+)<\/td><\/tr>/g)]
  const byBook = new Map<string, { pdf: number; page: number; title: string }[]>()
  for (const r of rows) {
    const id = r[1]
    if (!byBook.has(id.toLowerCase())) byBook.set(id.toLowerCase(), [])
    byBook.get(id.toLowerCase())!.push({ pdf: Number(r[2]), page: Number(r[4]), title: decode(r[3]) })
  }
  for (const [id, list] of byBook) {
    // the PDF page is the printed page plus the pages before page 1: take the usual difference
    const diffs = new Map<number, number>()
    for (const x of list) diffs.set(x.pdf - x.page, (diffs.get(x.pdf - x.page) ?? 0) + 1)
    const offset = [...diffs].sort((a, b) => b[1] - a[1])[0][0]
    const m = meta.get(id)
    const index = books.push({ id, title: m ? nice(m.title) : id, key, pages: m?.pages, offset }) - 1
    for (const x of list) tunes.push([x.title, index, x.page])
  }
}

const OLD = ['The Real Book, Volume 1 (old edition)', 'The Real Book, Volume 2 (old edition)', 'The Real Book, Volume 3 (old edition)']
for (const n of [1, 2, 3]) {
  const file = `${older}/real-book-${n}.json`
  if (!existsSync(file)) continue
  const list = JSON.parse(readFileSync(file, 'utf8')).canciones as { nombre: string; indice: number }[]
  const index = books.push({ id: `realbk${n}_old`, title: OLD[n - 1], key: 'C', offset: 0, edition: 'old' }) - 1
  const title = (t: string) => t.toLowerCase().replace(/(^|[\s(\-/"])([a-z])/g, (_, a, b) => a + b.toUpperCase())
  for (const x of list) tunes.push([title(x.nombre), index, x.indice])
}

writeFileSync('public/data/realbooks.json', JSON.stringify({ v: 1, books, tunes }))
console.log(`${books.length} books, ${tunes.length} tunes`)
