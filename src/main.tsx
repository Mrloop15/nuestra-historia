import { BookHeart, Gift as GiftIcon, Heart, Pencil } from 'lucide-react'
import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import type { SetStateAction } from 'react'
import '@fontsource/cormorant-garamond/latin-500.css'
import '@fontsource/cormorant-garamond/latin-600.css'
import '@fontsource/cormorant-garamond/latin-500-italic.css'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-700.css'
import { cloudConfigured, openGift } from './cloud'
import { exportGift, importGift } from './archive'
import { createGift, loadDraft, saveDraft } from './model'
import type { Gift } from './model'
import { demoGift } from './demo'
import Editor from './Editor'
import Reader, { scrollToPart } from './Reader'
import ShareDialog from './ShareDialog'
import './styles.css'

const requestedGift = new URLSearchParams(window.location.search).get('regalo')

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Puedes volver a intentarlo.'
}

function Header({ page, hasMemories, onEdit, onExample }: { page: 'example' | 'editor' | 'preview' | 'gift' | 'locked'; hasMemories: boolean; onEdit?: () => void; onExample?: () => void }) {
  return (
    <header className="site-header">
      <div className="site-nav page-width">
        {onExample ? <button type="button" className="wordmark" onClick={onExample}><span><Heart size={17} strokeWidth={2.1} /></span>Nuestra historia</button> : <div className="wordmark"><span><Heart size={17} strokeWidth={2.1} /></span>Nuestra historia</div>}
        {(page === 'example' || page === 'gift' || page === 'preview') && (
          <nav className="main-nav" aria-label="Recorrido del regalo">
            <button type="button" onClick={() => scrollToPart('portada')}>Portada</button>
            {hasMemories && <button type="button" onClick={() => scrollToPart('recuerdos')}>Recuerdos</button>}
            <button type="button" onClick={() => scrollToPart('carta')}>La carta</button>
          </nav>
        )}
        {onEdit && page !== 'editor' && <button type="button" className="button edit-button" onClick={onEdit}><Pencil size={15} /> {page === 'preview' ? 'Volver al editor' : 'Preparar regalo'}</button>}
        {page === 'editor' && onExample && <button type="button" className="button edit-button" onClick={onExample}><BookHeart size={17} /> Ver ejemplo</button>}
      </div>
      {page === 'preview' && <p className="preview-bar">Vista previa de tu regalo</p>}
    </header>
  )
}

function Footer() {
  return <footer className="site-footer page-width"><span>Nuestra historia</span><span>Hecho con cariño <Heart size={14} aria-hidden="true" /></span></footer>
}

function GuestApp({ id }: { id: string }) {
  const [gift, setGift] = useState<Gift | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const valid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)

  return <>
    <Header page={gift ? 'gift' : 'locked'} hasMemories={Boolean(gift?.memories.length)} />
    {gift ? <Reader gift={gift} /> : (
      <main id="contenido" className="guest page-width">
        <div className="guest-card">
          <div className="guest-icon"><GiftIcon size={27} strokeWidth={1.5} /></div>
          <h1>Tienes un <em>regalo</em></h1>
          {valid && cloudConfigured ? (<>
            <p>Escribe el código que te compartieron para abrirlo.</p>
            <form onSubmit={async event => {
              event.preventDefault()
              setError('')
              setBusy(true)
              try { setGift(await importGift(await openGift(id, code))) }
              catch (failure) { setError(errorMessage(failure)) }
              finally { setBusy(false) }
            }}>
              <label htmlFor="gift-code">Código del regalo</label>
              <input id="gift-code" type="text" autoCapitalize="characters" autoComplete="off" spellCheck={false} required value={code} maxLength={48} onChange={event => setCode(event.target.value)} />
              {error && <p role="alert" className="form-error">{error}</p>}
              <button type="submit" className="button button-primary" disabled={busy}><Heart size={17} /> {busy ? 'Abriendo…' : 'Abrir regalo'}</button>
            </form>
          </>) : <p>{valid ? 'El servicio del regalo aún está pendiente de configurar.' : 'El enlace del regalo está incompleto. Pide que te compartan el enlace original.'}</p>}
        </div>
      </main>
    )}
    <Footer />
  </>
}

function downloadArchive(blob: Blob) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'nuestra-historia.zip'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

function WorkspaceApp() {
  const [page, setPage] = useState<'example' | 'editor' | 'preview'>(() => window.location.hash === '#editar' ? 'editor' : 'example')
  const [gift, setGift] = useState<Gift | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [sharing, setSharing] = useState(false)

  useEffect(() => {
    let active = true
    loadDraft().then(draft => { if (active) setGift(draft) })
      .catch(error => { if (active) setStatus(errorMessage(error)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!gift || loading) return
    let current = true
    saveDraft(gift).catch(error => { if (current) setStatus(errorMessage(error)) })
    return () => { current = false }
  }, [gift, loading])

  function changePage(next: typeof page) {
    setPage(next)
    window.history.replaceState(window.history.state, '', next === 'editor' ? '#editar' : window.location.pathname)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function updateGift(value: SetStateAction<Gift>) {
    setGift(previous => typeof value === 'function' ? value(previous ?? createGift()) : value)
  }

  async function handleExport() {
    if (!gift) return
    setBusy(true)
    try {
      downloadArchive(await exportGift(gift))
      setStatus('Respaldo descargado.')
    } catch (error) { setStatus(errorMessage(error)) }
    finally { setBusy(false) }
  }

  async function handleImport(file: File) {
    setBusy(true)
    try {
      const restored = await importGift(file)
      if (gift && !window.confirm('¿Quieres reemplazar el borrador de este dispositivo con el respaldo que elegiste?')) return
      setGift(restored)
      setStatus('Regalo recuperado del respaldo.')
    } catch (error) { setStatus(errorMessage(error)) }
    finally { setBusy(false) }
  }

  const readGift = page === 'preview' && gift ? gift : demoGift
  const returnToEdit = () => changePage('editor')
  return <>
    <a className="skip-link" href="#contenido">Ir al contenido</a>
    <Header page={page} hasMemories={readGift.memories.length > 0} onExample={() => changePage('example')} onEdit={returnToEdit} />
    {page === 'editor'
      ? loading ? <main id="contenido" className="page-width editor-page"><p role="status" className="loading-message">Cargando el borrador…</p></main> : <Editor
        gift={gift ?? demoGift} setGift={updateGift} onPreview={() => changePage('preview')}
        onExport={handleExport} onImport={handleImport} onPublish={() => setSharing(true)}
        status={status} busy={busy} demo={!gift} onStart={() => { setGift(createGift()); setStatus('El borrador se guarda en este dispositivo.') }}
      /> : <Reader key={page} gift={readGift} example={page === 'example'} onEdit={page === 'preview' ? returnToEdit : undefined} />}
    <Footer />
    {sharing && gift && <ShareDialog gift={gift} onClose={() => setSharing(false)} />}
  </>
}

createRoot(document.getElementById('root')!).render(requestedGift !== null ? <GuestApp id={requestedGift} /> : <WorkspaceApp />)
