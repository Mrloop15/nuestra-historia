import { Clipboard, CloudUpload, KeyRound, Link2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { exportGift } from './archive'
import { cloudConfigured, getEditorEmail, publishGift, signInEditor, signOutEditor } from './cloud'
import type { Gift } from './model'

const inviteAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function newCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), value => inviteAlphabet[value % inviteAlphabet.length]).join('')
}

function priorCode(id: string) {
  try { return window.localStorage.getItem(`nuestra-historia:codigo:${id}`) ?? newCode() }
  catch { return newCode() }
}

function prettyCode(code: string) {
  return (code.match(/.{1,4}/g) ?? []).join('-')
}

export default function ShareDialog({ gift, onClose }: { gift: Gift; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [editor, setEditor] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState(() => prettyCode(priorCode(gift.id)))
  const [busy, setBusy] = useState(cloudConfigured)
  const [shared, setShared] = useState<{ url: string; code: string } | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => { dialog.current?.showModal() }, [])
  useEffect(() => {
    if (!cloudConfigured) return
    let current = true
    getEditorEmail().then(value => { if (current) setEditor(value) })
      .catch(failure => { if (current) setError(failure instanceof Error ? failure.message : 'No pudimos comprobar tu sesión.') })
      .finally(() => { if (current) setBusy(false) })
    return () => { current = false }
  }, [])

  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try { await action() }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Ocurrió un error. Vuelve a intentarlo.') }
    finally { setBusy(false) }
  }

  async function copy(text: string, label: string) {
    try { await navigator.clipboard.writeText(text); setMessage(`${label} copiado.`) }
    catch { setMessage('Selecciona el texto del campo para copiarlo.') }
  }

  return <dialog className="share-dialog" ref={dialog} aria-labelledby="share-title" onClose={onClose}>
    <button type="button" className="icon-button dialog-close" aria-label="Cerrar" onClick={onClose}><X size={22} /></button>
    <div className="guest-icon"><CloudUpload size={24} strokeWidth={1.6} /></div>
    <h2 id="share-title">Compartir regalo</h2>
    {!cloudConfigured ? <p>Publicar requiere vincular el proyecto de Supabase. Puedes seguir preparando, previsualizando y exportando tu regalo en este dispositivo.</p> : shared ? <>
      <p>El regalo ya está disponible. Comparte el enlace y el código con tu pareja.</p>
      <div className="share-output">
        <label htmlFor="share-url"><Link2 size={16} /> Enlace</label>
        <div><input id="share-url" readOnly value={shared.url} onFocus={event => event.target.select()} /><button type="button" className="icon-button" aria-label="Copiar enlace" onClick={() => copy(shared.url, 'Enlace')}><Clipboard size={20} /></button></div>
        <label htmlFor="share-code"><KeyRound size={16} /> Código</label>
        <div><input id="share-code" readOnly value={shared.code} onFocus={event => event.target.select()} /><button type="button" className="icon-button" aria-label="Copiar código" onClick={() => copy(shared.code, 'Código')}><Clipboard size={20} /></button></div>
      </div>
      <p className="form-status" role="status">{message}</p>
    </> : editor ? <form onSubmit={event => {
      event.preventDefault()
      void run(async () => {
        const normalized = code.replace(/[\s-]/g, '').toUpperCase()
        if (!/^[A-Z0-9]{10,32}$/.test(normalized)) throw new Error('Escribe un código de 10 a 32 letras o números.')
        await publishGift(gift.id, await exportGift(gift), normalized)
        try { window.localStorage.setItem(`nuestra-historia:codigo:${gift.id}`, normalized) } catch { /* El código queda visible tras publicar. */ }
        const url = new URL(window.location.href)
        url.search = ''
        url.searchParams.set('regalo', gift.id)
        url.hash = ''
        setShared({ url: url.toString(), code: prettyCode(normalized) })
      })
    }}>
      <p>El enlace se abre con este código. Puedes reutilizar el código anterior al publicar cambios.</p>
      <label htmlFor="access-code">Código de acceso</label>
      <input id="access-code" value={code} onChange={event => setCode(event.target.value)} spellCheck={false} autoCapitalize="characters" maxLength={48} required />
      {error && <p role="alert" className="form-error">{error}</p>}
      <button type="submit" className="button button-primary" disabled={busy}><CloudUpload size={18} /> {busy ? 'Publicando…' : 'Publicar regalo'}</button>
      <button type="button" className="button button-ghost" disabled={busy} onClick={() => run(async () => { await signOutEditor(); setEditor(null) })}>Cerrar sesión</button>
    </form> : <form onSubmit={event => {
      event.preventDefault()
      void run(async () => {
        await signInEditor(email.trim(), password)
        setEditor(email.trim())
        setPassword('')
      })
    }}>
      <p>Entra con tu cuenta de editor para publicar el regalo.</p>
      <label htmlFor="editor-email">Correo</label>
      <input id="editor-email" type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required />
      <label htmlFor="editor-password">Contraseña</label>
      <input id="editor-password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required />
      {error && <p role="alert" className="form-error">{error}</p>}
      <button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Comprobando…' : 'Entrar'}</button>
    </form>}
  </dialog>
}
