// Pepirreal: the page of a tune from the user's own Real Book PDFs, shown in place of the chord
// chart when the tune is read in the book's key. Nothing here leaves the device.
import { useEffect, useMemo, useRef, useState } from 'react'
import { addBook, bookList, bookPdf, confirmPage, findSong, KEY_SHIFT, loadBooks, pinPage, removeBook, unpin, updateBook, useBooks, type BookHit, type IndexBook } from '../lib/realBooks'
import type { Song } from '../lib/ireal'

/** the PDF page drawn to fit the width it is given */
function PdfPage({ fileId, page }: { fileId: string; page: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const view = box.current
    if (!view) return
    let closed = false
    setError('')
    void (async () => {
      try {
        const doc = await bookPdf(fileId)
        if (closed) return
        const p = await doc.getPage(Math.max(1, Math.min(doc.numPages, page)))
        const size = p.getViewport({ scale: 1 })
        const viewport = p.getViewport({ scale: Math.min(2200 / size.width, 3000 / size.height) })
        const canvas = document.createElement('canvas')
        canvas.width = viewport.width
        canvas.height = viewport.height
        await p.render({ canvas, viewport }).promise
        if (!closed) view.replaceChildren(canvas)
      } catch (e) {
        if (!closed) setError(e instanceof Error && e.message ? e.message : 'No se puede mostrar esta página')
      }
    })()
    return () => {
      closed = true
    }
  }, [fileId, page])
  return (
    <>
      {error && <p className="editor-errors">{error}</p>}
      <div className="realbook-page" ref={box} />
    </>
  )
}

interface ViewProps {
  song: Song
  /** semitones the reader's part is written in (instrument), to pick C, B♭ or E♭ books */
  writtenShift: number
  /** true when the song is shown in its original key */
  originalKey: boolean
  /** the chord chart, shown when there is no page or the user prefers it */
  chart: React.ReactNode
  showBook: boolean
  onShowBook: (on: boolean) => void
}

/** the Real Book page of a song when there is one for this key, with a switch back to the chart */
export function RealBookView({ song, writtenShift, originalKey, chart, showBook, onShowBook }: ViewProps) {
  const { files } = useBooks()
  useEffect(() => void loadBooks(), [])
  const hits = useMemo(() => findSong(song.id, song.title).filter((h) => !h.book || KEY_SHIFT[h.book.key] === ((writtenShift % 12) + 12) % 12 || h.pinned), [song.id, song.title, files, writtenShift])
  const [choice, setChoice] = useState(0)
  const [page, setPage] = useState<number | null>(null)
  const [searching, setSearching] = useState<string | null>(null)
  useEffect(() => {
    setChoice(0)
    setPage(null)
    setSearching(null)
  }, [song.id])
  const hit: BookHit | undefined = hits[choice] ?? hits[0]
  if (!files.length) return <>{chart}</>
  const canShow = originalKey && (hit || searching)
  const bar = (
    <div className="realbook-bar">
      {originalKey && (hit || searching) ? (
        <div className="seg" role="group" aria-label="Ver">
          <button className={showBook ? 'on' : ''} onClick={() => onShowBook(true)}>Real Book</button>
          <button className={!showBook ? 'on' : ''} onClick={() => onShowBook(false)}>Cifrado</button>
        </div>
      ) : (
        <span className="muted small">{originalKey ? 'Este tema no está en tus Real Books' : 'El Real Book se ve en el tono original'}</span>
      )}
      {originalKey && !hit && !searching && (
        <button className="btn small" onClick={() => { setSearching(files[0].id); setPage(1); onShowBook(true) }}>Buscarlo en un libro</button>
      )}
    </div>
  )
  if (!canShow || !showBook) return <>{bar}{chart}</>
  const fileId = searching ?? hit!.file.id
  const file = files.find((f) => f.id === fileId) ?? files[0]
  const shown = page ?? hit?.page ?? 1
  const moved = page !== null && (!hit || searching || page !== hit.page)
  const save = async () => {
    if (searching || !hit) await pinPage(song.id, file.id, shown)
    else await confirmPage(song.id, hit, shown)
    setSearching(null)
    setPage(null)
  }
  return (
    <>
      {bar}
      <div className="realbook">
        <div className="realbook-tools">
          {searching ? (
            <select value={file.id} onChange={(e) => { setSearching(e.target.value); setPage(1) }} aria-label="Libro">
              {files.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          ) : hits.length > 1 ? (
            <select value={choice} onChange={(e) => { setChoice(Number(e.target.value)); setPage(null) }} aria-label="Libro">
              {hits.map((h, i) => <option key={i} value={i}>{h.book?.title ?? h.file.name}{h.printed ? ` · pág. ${h.printed}` : ''}</option>)}
            </select>
          ) : (
            <span className="realbook-title">{hit?.book?.title ?? file.name}{hit?.printed ? ` · pág. ${hit.printed}` : ''}</span>
          )}
          <div className="realbook-turn">
            <button className="btn" aria-label="Página anterior" disabled={shown <= 1} onClick={() => setPage(shown - 1)}>‹</button>
            <span>{shown} / {file.pages}</span>
            <button className="btn" aria-label="Página siguiente" disabled={shown >= file.pages} onClick={() => setPage(shown + 1)}>›</button>
          </div>
          {moved && <button className="btn primary small" onClick={() => void save()}>Es esta página</button>}
          {!moved && hit && !hit.pinned && !hit.file.checked && <span className="muted small">¿No es el tema? Pasa páginas hasta encontrarlo y pulsa «Es esta página»: el libro queda ajustado.</span>}
          {!moved && hit?.pinned && <button className="btn small" onClick={() => void unpin(song.id)}>Olvidar esta página</button>}
        </div>
        <PdfPage fileId={file.id} page={shown} />
      </div>
    </>
  )
}

/** Settings: the user's Real Book PDFs */
export function RealBooksSettings() {
  const { files } = useBooks()
  const [books, setBooks] = useState<IndexBook[]>([])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    void loadBooks()
    void bookList().then(setBooks).catch(() => null)
  }, [])
  const add = async (list: FileList | null) => {
    if (!list?.length) return
    setError('')
    for (const f of Array.from(list)) {
      setBusy(`Leyendo ${f.name}…`)
      try {
        await addBook(f)
      } catch (e) {
        setError(e instanceof Error && e.message ? e.message : `No se pudo leer ${f.name}`)
      }
    }
    setBusy('')
  }
  const groups: [string, IndexBook[]][] = [
    ['En Do (C)', books.filter((b) => b.key === 'C')],
    ['En Si♭ (B♭)', books.filter((b) => b.key === 'Bb')],
    ['En Mi♭ (E♭)', books.filter((b) => b.key === 'Eb')],
  ]
  return (
    <div className="realbook-settings">
      <p className="muted small">Añade los PDF de tus Real Books. Se guardan solo en este dispositivo y nunca se suben a internet. Cuando un tema está en su tono original, se ve la página del libro en lugar del cifrado.</p>
      {files.map((f) => (
        <div className="realbook-file" key={f.id}>
          <div className="realbook-file-name">
            <strong>{f.name}</strong>
            <span className="muted small">{f.pages} páginas{f.checked ? ' · ajustado' : ''}</span>
          </div>
          <select value={f.book} aria-label={`Qué libro es ${f.name}`} onChange={(e) => void updateBook(f.id, { book: e.target.value })}>
            <option value="">Otro libro (sin índice)</option>
            {groups.map(([label, list]) => (
              <optgroup key={label} label={label}>
                {list.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
              </optgroup>
            ))}
          </select>
          <button className="btn danger small" onClick={() => void removeBook(f.id)}>Quitar</button>
        </div>
      ))}
      {error && <div className="editor-errors">{error}</div>}
      <label className="btn file primary">
        {busy || 'Añadir Real Books (PDF)…'}
        <input type="file" accept="application/pdf,.pdf" multiple disabled={!!busy} onChange={(e) => { void add(e.target.files); e.target.value = '' }} />
      </label>
    </div>
  )
}
