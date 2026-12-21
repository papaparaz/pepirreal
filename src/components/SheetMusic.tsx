import { useEffect, useRef, useState } from 'react'
import { createStore, delMany, get, keys, update } from 'idb-keyval'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { effectiveTempo, player, type PlaySettings } from '../audio/engine'
import { prettyKey, transposeKey } from '../lib/chords'
import { flag, owner, useAccount } from '../sync/account'
import { newId, type Song } from '../lib/ireal'
import './SheetMusic.css'

type Props = { song: Song; settings: PlaySettings; onPlay: () => void; onStop: () => void; playing: boolean; loading: boolean }
type Attachment = { id: string; name: string; file?: { data: ArrayBuffer; type: string } }
const store = createStore('jazzbook.sheets', 'attachments')

export async function removeSheets(uid: string) {
  const prefix = JSON.stringify([uid]).slice(0, -1) + ','
  const owned = (await keys(store)).filter(k => typeof k === 'string' && k.startsWith(prefix))
  if (owned.length) await delMany(owned, store)
}

async function read(file: File): Promise<Attachment> {
  const base = { name: file.name, id: newId() }
  if (!file.size || file.size > 25 * 1024 ** 2) throw Error()
  const signature = String.fromCharCode(...new Uint8Array(await file.slice(0, 8).arrayBuffer()))
  const type = signature.startsWith('%PDF-') ? 'application/pdf' : signature.startsWith('\x89PNG\r\n\x1a\n') ? 'image/png' : signature.startsWith('\xff\xd8\xff') ? 'image/jpeg' : null
  if (!type) throw Error()
  return { ...base, file: { data: await file.arrayBuffer(), type } }
}

function Pages({ file, transport }: { file: NonNullable<Attachment['file']>; transport: React.ReactNode }) {
  const [page, turn] = useState(1)
  const [pages, count] = useState(1)
  const [zoom, resize] = useState(() => window.innerWidth < 700 || window.innerWidth > window.innerHeight ? 100 : 0)
  const [error, fail] = useState(false)
  const scroll = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function turnPage(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return
      const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (!delta || pages === 1) return
      e.preventDefault()
      turn(current => Math.max(1, Math.min(pages, current + delta)))
    }
    window.addEventListener('keydown', turnPage)
    return () => window.removeEventListener('keydown', turnPage)
  }, [pages])
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const view = box.current!
    scroll.current?.scrollTo(0, 0)
    let closed = false
    let release = () => {}
    fail(false)
    async function render() {
      if (file.type !== 'application/pdf') {
        const image = new Image()
        image.alt = 'Sheet music'
        image.src = URL.createObjectURL(new Blob([file.data], {type:file.type}))
        release = () => URL.revokeObjectURL(image.src)
        await image.decode()
        if (!closed) view.replaceChildren(image)
        return
      }
      const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs')
      pdf.GlobalWorkerOptions.workerSrc = workerUrl
      const data = file.data.slice(0)
      if (closed) return
      const task = pdf.getDocument({ data, useWasm: false, maxImageSize: 32000000 })
      release = () => { void task.destroy() }
      const doc = await task.promise
      if (closed) return
      count(doc.numPages)
      const sheet = await doc.getPage(page)
      const size = sheet.getViewport({ scale: 1 })
      const viewport = sheet.getViewport({ scale: Math.min(2600 / size.width, 3600 / size.height) })
      const canvas = document.createElement('canvas')
      canvas.width = viewport.width
      canvas.height = viewport.height
      await sheet.render({ canvas, viewport }).promise
      if (!closed) view.replaceChildren(canvas)
    }
    render().catch(() => { if (!closed) fail(true) })
    return () => { closed = true; release(); view.replaceChildren() }
  }, [file, page])
  return <>
    {error && <span role="alert">Can’t display this page. Check for damage or password protection.</span>}
    <div ref={scroll} className={`sheet-scroll${zoom ? '' : ' fit-page'}`}>
      <div ref={box} style={{width: `${zoom || 100}%`}} />
    </div>
    <footer className="sheet-transport">
      {transport}
      {pages > 1 && <div className="sheet-turn">
        <button className="btn" aria-label="Previous page" disabled={page === 1} onClick={() => turn(page - 1)}>‹</button>
        <span aria-live="polite">{page} / {pages}</span>
        <button className="btn" aria-label="Next page" disabled={page === pages} onClick={() => turn(page + 1)}>›</button>
      </div>}
      <select className="popup" aria-label="Zoom" value={zoom} onChange={e => resize(+e.target.value)}>
        <option value={0}>Fit page</option><option value={100}>Fit width</option>
        {[125,150,200,300].map(z => <option key={z} value={z}>{z}%</option>)}
      </select>
    </footer>
  </>
}

export function SheetMusic(props: Props) {
  const account = useAccount()
  const uid = flag.uid()
  if (account.switching || flag.pending() || (uid && owner.get()?.id !== uid)) return <p>Finish signing in or switching accounts to open sheet music.</p>
  const scope = JSON.stringify([owner.get()?.id ?? uid, props.song.id])
  return <Attachments key={scope} scope={scope} {...props} />
}

function Attachments({ scope, song, settings, onPlay, onStop, playing, loading }: Props & { scope: string }) {
  const [files, list] = useState<Attachment[]>([])
  const [manage, setManage] = useState(false)
  const [selected, select] = useState('')
  const [busy, lock] = useState(true)
  const [error, warn] = useState('')
  const sheets = files.filter(a => a.file)
  const sheet = sheets.find(a => a.id === selected) ?? sheets[0]
  const tempo = effectiveTempo(song, settings)
  useEffect(() => {
    Promise.resolve().then(() => get<Attachment[]>(scope, store)).then(items => { list(items ?? []); lock(false) }).catch(() => warn('Allow site storage to open your files.'))
    return player.onError(warn)
  }, [scope])

  async function change(file?: File, remove?: Attachment) {
    if (remove && !confirm(`Remove “${remove.name}” from this device?`)) return
    lock(true)
    warn('')
    let added: Attachment | undefined
    try {
      if (file) added = await read(file)
      let result: Attachment[] = []
      await update<Attachment[]>(scope, (items = []) => {
        result = items.filter(a => a.id !== remove?.id)
        if (added) result.push(added)
        return result
      }, store)
      list(result)
      if (added?.file) select(added.id)
      if (added) setManage(false)
    } catch {
      warn(file && !added ? 'Choose a PDF, PNG or JPEG under 25 MB.' : 'Couldn’t save changes. Check storage permissions and free space.')
    } finally { lock(false) }
  }

  const picker = <label className="btn sheet-add">{sheet ? 'Add another' : 'Choose PDF or image'}
    <input type="file" disabled={busy} accept="application/pdf,image/png,image/jpeg" onChange={e => {
      const file = e.target.files?.[0]
      if (file) void change(file)
      e.target.value = ''
    }} />
  </label>
  const transport = <>
    <button className="btn primary" onClick={() => {
      if (playing || loading) return onStop()
      warn('')
      onPlay()
    }}>{loading ? 'Cancel' : playing ? 'Stop' : 'Play backing'}</button>
    <span className="sheet-key">{prettyKey(transposeKey(song.key, settings.transpose))} · {tempo} bpm</span>
  </>
  return <div className="sheet-music">
    {error && <span role="alert">{error}</span>}
    {!sheet ? <div className="sheet-empty">
      <h3>Play along with your own chart</h3>
      <p>Pepirreal plays the backing for <strong>{song.title}</strong>. Choose a chart in the same key and arrangement.</p>
      <p>{prettyKey(transposeKey(song.key, settings.transpose))} · {tempo} bpm</p>
      {picker}
      <small>PDF, JPEG or PNG · up to 25 MB<br/>Saved in this browser only. Not shared with the band.</small>
    </div> : <>
      <div className="sheet-files">
        {sheets.length === 1 ? <span>{sheet.name}</span> : <select className="popup" aria-label="Sheet" value={sheet.id} onChange={e => select(e.target.value)}>
          {sheets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>}
        <button className="music-manage" aria-expanded={manage} onClick={() => setManage(!manage)}>{manage ? 'Hide files' : 'Manage files'}</button>
      </div>
      {manage && <div className="sheet-files">{picker}<button className="btn" disabled={busy} onClick={() => change(undefined, sheet)}>Remove sheet</button></div>}
      <Pages key={sheet.id} file={sheet.file!} transport={transport} />
    </>}
  </div>
}
