// Pepirreal: the user's own PDFs of the Real Book and other fake books. The PDFs stay on this
// device (IndexedDB) and are never uploaded. A bundled index (titles and page numbers only, see
// scripts/build-realbooks.ts) finds the page of a tune; each PDF has its own page offset, which
// the user can correct once, and a tune whose page the index misses can be pinned by hand.
import { createStore, del, get, set, type UseStore } from 'idb-keyval'
import { useSyncExternalStore } from 'react'

export type BookKey = 'C' | 'Bb' | 'Eb'
export interface IndexBook {
  id: string
  title: string
  key: BookKey
  pages?: number
  /** PDF page minus printed page in the scan the index was made from */
  offset: number
  edition?: string
}
interface RealBookIndex {
  books: IndexBook[]
  tunes: [string, number, number][]
}

/** a PDF the user added */
export interface BookFile {
  id: string
  name: string
  /** which book of the index it is ('' = not in the index) */
  book: string
  pages: number
  /** PDF page minus printed page for this scan */
  offset: number
  /** set once the user has checked a page, so later fixes pin single tunes */
  checked: boolean
  added: number
}

/** a tune pinned by hand to a page of a file */
interface Pin {
  file: string
  page: number
}

export interface BookHit {
  file: BookFile
  book: IndexBook | null
  /** page printed in the book (index hits) */
  printed: number | null
  /** page of the PDF to show */
  page: number
  pinned: boolean
}

export const KEY_SHIFT: Record<BookKey, number> = { C: 0, Bb: 2, Eb: 9 }

let dataStore: UseStore | null = null
let metaStore: UseStore | null = null
const data = () => (dataStore ??= createStore('pepirreal.books', 'pdfs'))
const meta = () => (metaStore ??= createStore('pepirreal.bookmeta', 'meta'))

let files: BookFile[] | null = null
let pins: Record<string, Pin> = {}
let index: RealBookIndex | null = null
let byTitle: Map<string, [number, number][]> | null = null
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()
let version = 0
const emit = () => {
  version++
  listeners.forEach((l) => l())
}

/** a title reduced for matching: no accents, case, articles, parentheses or punctuation */
export function normTitle(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/^\s*(the|a|an)\s+/, '')
    .replace(/,\s*(the|a|an)\s*$/, '')
    .replace(/[^a-z0-9]+/g, '')
}

async function loadIndex(): Promise<RealBookIndex> {
  if (index) return index
  const base = import.meta.env?.BASE_URL ?? '/'
  const res = await fetch(`${base}data/realbooks.json`)
  const json = (await res.json()) as RealBookIndex
  index = json
  byTitle = new Map()
  for (const [title, book, page] of json.tunes) {
    const k = normTitle(title)
    if (!byTitle.has(k)) byTitle.set(k, [])
    byTitle.get(k)!.push([book, page])
  }
  return json
}

export function loadBooks(): Promise<void> {
  return (loading ??= (async () => {
    try {
      files = ((await get('files', meta())) as BookFile[] | undefined) ?? []
      pins = ((await get('pins', meta())) as Record<string, Pin> | undefined) ?? {}
    } catch {
      files = []
    }
    if (files.length) await loadIndex().catch(() => null)
    emit()
  })())
}

const saveMeta = async () => {
  await set('files', files ?? [], meta())
  await set('pins', pins, meta())
  emit()
}

export function useBooks() {
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => version,
  )
  return { files: files ?? [], index, ready: files !== null }
}

export async function bookList(): Promise<IndexBook[]> {
  return (await loadIndex()).books
}

/** the book a PDF most likely is, from its name and number of pages */
export function guessBook(name: string, pages: number, books: IndexBook[]): string {
  const n = name.toLowerCase().replace(/[_\-.]+/g, ' ')
  const key: BookKey = /\b(bb|sib|si ?bemol|b flat|b♭)\b/.test(n) ? 'Bb' : /\b(eb|mib|mi ?bemol|e flat|e♭)\b/.test(n) ? 'Eb' : 'C'
  const vol = n.match(/(?:vol(?:ume)?\.?\s*|bk|book\s*|\s)(\d|iii|ii|i)\b/)?.[1] ?? n.match(/(\d)/)?.[1]
  const v = vol === 'iii' ? '3' : vol === 'ii' ? '2' : vol === 'i' ? '1' : vol
  const family = /new/.test(n) ? 'newreal' : /real/.test(n) ? 'realbk' : ''
  if (!family || !v) return ''
  const candidates = books.filter((b) => b.id.startsWith(`${family}${v}_`) && (b.edition === 'old' ? key === 'C' : b.key === key))
  return (candidates.find((b) => b.pages === pages) ?? candidates.find((b) => b.edition !== 'old' && b.pages && Math.abs(b.pages - pages) < 6) ?? candidates.find((b) => b.edition === 'old') ?? candidates[0])?.id ?? ''
}

async function pageCount(buf: ArrayBuffer): Promise<number> {
  const pdf = await pdfLib()
  const task = pdf.getDocument({ data: buf.slice(0), useWasm: false })
  try {
    return (await task.promise).numPages
  } finally {
    void task.destroy()
  }
}

export async function addBook(file: File): Promise<BookFile> {
  const head = String.fromCharCode(...new Uint8Array(await file.slice(0, 5).arrayBuffer()))
  if (head !== '%PDF-') throw new Error(`${file.name} is not a PDF`)
  await loadBooks()
  const books = (await loadIndex()).books
  const buf = await file.arrayBuffer()
  const pages = await pageCount(buf)
  const book = guessBook(file.name, pages, books)
  const ib = books.find((b) => b.id === book)
  const f: BookFile = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, name: file.name, book, pages, offset: ib?.offset ?? 0, checked: false, added: Date.now() }
  await set(f.id, buf, data())
  // ask the browser to keep the books (Safari may otherwise clear site data of an unused web app)
  void navigator.storage?.persist?.().catch(() => false)
  files = [...(files ?? []), f]
  await saveMeta()
  return f
}

export async function updateBook(id: string, patch: Partial<Pick<BookFile, 'book' | 'offset' | 'checked'>>) {
  if (!files) return
  const books = index?.books ?? []
  files = files.map((f) => {
    if (f.id !== id) return f
    const next = { ...f, ...patch }
    // a different book starts from that book's usual offset
    if (patch.book !== undefined && patch.offset === undefined) {
      next.offset = books.find((b) => b.id === patch.book)?.offset ?? 0
      next.checked = false
    }
    return next
  })
  await saveMeta()
}

export async function removeBook(id: string) {
  if (!files) return
  files = files.filter((f) => f.id !== id)
  for (const [song, p] of Object.entries(pins)) if (p.file === id) delete pins[song]
  pdfCache.delete(id)
  await del(id, data())
  await saveMeta()
}

/** the pages where a song is found in the user's books, best first */
export function findSong(songId: string, title: string): BookHit[] {
  if (!files?.length) return []
  const hits: BookHit[] = []
  const pin = pins[songId]
  const pinnedFile = pin && files.find((f) => f.id === pin.file)
  if (pin && pinnedFile) hits.push({ file: pinnedFile, book: index?.books.find((b) => b.id === pinnedFile.book) ?? null, printed: null, page: pin.page, pinned: true })
  const found = byTitle?.get(normTitle(title)) ?? []
  for (const [bi, printed] of found) {
    const book = index!.books[bi]
    for (const f of files) {
      if (f.book !== book.id || (pinnedFile && f.id === pinnedFile.id)) continue
      const page = printed + f.offset
      if (page >= 1 && page <= f.pages) hits.push({ file: f, book, printed, page, pinned: false })
    }
  }
  return hits
}

/** the user says the page shown is the right one for this song */
export async function confirmPage(songId: string, hit: BookHit, page: number) {
  if (!hit.pinned && hit.printed !== null && !hit.file.checked) {
    // the first check of a book fixes the offset of the whole scan
    await updateBook(hit.file.id, { offset: page - hit.printed, checked: true })
    return
  }
  if (!hit.pinned && page === hit.page) {
    await updateBook(hit.file.id, { checked: true })
    return
  }
  pins = { ...pins, [songId]: { file: hit.file.id, page } }
  await saveMeta()
}

export async function unpin(songId: string) {
  if (!pins[songId]) return
  const { [songId]: _, ...rest } = pins
  pins = rest
  await saveMeta()
}

/** pins a song to a page of a book by hand (for tunes the index does not know) */
export async function pinPage(songId: string, fileId: string, page: number) {
  pins = { ...pins, [songId]: { file: fileId, page } }
  await saveMeta()
}

// ---- PDF rendering ----

type PdfDoc = Awaited<ReturnType<typeof openPdf>>
const pdfCache = new Map<string, Promise<PdfDoc>>()

async function pdfLib() {
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const { default: workerUrl } = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')
  pdf.GlobalWorkerOptions.workerSrc = workerUrl
  return pdf
}

async function openPdf(buf: ArrayBuffer) {
  const pdf = await pdfLib()
  return pdf.getDocument({ data: buf, useWasm: false, maxImageSize: 32000000 }).promise
}

export function bookPdf(fileId: string): Promise<PdfDoc> {
  let p = pdfCache.get(fileId)
  if (!p) {
    p = (async () => {
      const buf = (await get(fileId, data())) as ArrayBuffer | undefined
      if (!buf) throw new Error('This book is no longer on this device')
      return openPdf(buf)
    })()
    pdfCache.set(fileId, p)
    p.catch(() => pdfCache.delete(fileId))
  }
  return p
}
