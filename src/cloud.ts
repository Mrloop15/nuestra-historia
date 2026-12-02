import { createClient } from '@supabase/supabase-js'

const projectUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const publishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim()
const bucket = 'nuestra-historia-gifts'
const maxArchiveBytes = 50_000_000
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const cloudConfigured = Boolean(projectUrl && publishableKey)

function connect(role: 'editor' | 'visitor') {
  if (!projectUrl || !publishableKey) return null

  return createClient(projectUrl, publishableKey, {
    auth: {
      detectSessionInUrl: false,
      storageKey: `nuestra-historia-${role}-${new URL(projectUrl).hostname}`,
    },
  })
}

const editor = connect('editor')
const visitor = connect('visitor')

function requireClient(client: ReturnType<typeof connect>) {
  if (!client) throw new Error('La publicación en línea aún no está conectada.')
  return client
}

function normalizeCode(input: string) {
  return input.replace(/[\s-]+/g, '').toUpperCase()
}

export async function getEditorEmail(): Promise<string | null> {
  if (!editor) return null

  const { data: { session }, error } = await editor.auth.getSession()
  if (error || !session?.user.email) return null

  const { data: allowed } = await editor.rpc('nh_editor_allowed')
  return allowed === true ? session.user.email : null
}

export async function signInEditor(email: string, password: string): Promise<void> {
  const client = requireClient(editor)
  const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
  if (error) {
    if (error.code === 'invalid_credentials' || error.code === 'email_not_confirmed') {
      throw new Error('Revisa el correo y la contraseña del editor.')
    }
    throw new Error('No se pudo iniciar sesión. Revisa la conexión e inténtalo nuevamente.')
  }

  const { data: allowed, error: permissionError } = await client.rpc('nh_editor_allowed')
  if (allowed !== true) {
    await client.auth.signOut({ scope: 'local' })
    throw new Error(permissionError
      ? 'No se pudo verificar el acceso al editor. Revisa la configuración de Supabase.'
      : 'Esta cuenta aún no tiene acceso para publicar regalos.')
  }
}

export async function signOutEditor(): Promise<void> {
  if (!editor) return

  const { error } = await editor.auth.signOut({ scope: 'local' })
  if (error) throw new Error('No se pudo cerrar la sesión. Inténtalo nuevamente.')
}

export async function publishGift(id: string, archive: Blob, code: string): Promise<void> {
  const client = requireClient(editor)
  const invitationCode = normalizeCode(code)

  if (!uuid.test(id)) throw new Error('El identificador del regalo no es válido.')
  if (!/^[A-Z0-9]{10,32}$/.test(invitationCode)) {
    throw new Error('El código debe tener entre 10 y 32 letras o números.')
  }
  if (archive.size < 1 || archive.size > maxArchiveBytes) {
    throw new Error('El regalo debe ocupar menos de 50 MB para compartirlo en línea.')
  }

  const { data: { session }, error: sessionError } = await client.auth.getSession()
  if (sessionError || !session?.user.email) {
    throw new Error('Inicia sesión en el editor para publicar el regalo.')
  }

  const archivePath = `${session.user.id}/${id.toLowerCase()}/${crypto.randomUUID()}.zip`
  const storage = client.storage.from(bucket)
  const zip = archive.slice(0, archive.size, 'application/zip')
  const { error: uploadError } = await storage.upload(archivePath, zip, {
    cacheControl: '0',
    contentType: 'application/zip',
    upsert: false,
  })
  if (uploadError) {
    throw new Error('No se pudo subir el regalo. Revisa tu conexión y el espacio disponible en Supabase.')
  }

  const { data: previousPath, error: publishError } = await client.rpc('nh_publish_archive', {
    gift_id: id,
    archive_path: archivePath,
    invitation_code: invitationCode,
  })
  if (publishError) {
    // Leave the upload intact if the response could have been lost after publication.
    if (publishError.code === '42501' || publishError.code === '22023') {
      await storage.remove([archivePath]).catch(() => undefined)
    }
    if (publishError.code === '42501') {
      throw new Error('Esta cuenta no tiene permiso para actualizar el regalo.')
    }
    throw new Error('No se pudo confirmar la publicación. Inténtalo nuevamente.')
  }

  if (typeof previousPath === 'string') {
    await storage.remove([previousPath]).catch(() => undefined)
  }
}

export async function openGift(id: string, code: string): Promise<Blob> {
  const client = requireClient(visitor)
  const invitationCode = normalizeCode(code)
  if (!uuid.test(id) || !/^[A-Z0-9]{10,32}$/.test(invitationCode)) {
    throw new Error('Revisa el enlace y el código del regalo.')
  }

  const { data: { session } } = await client.auth.getSession()
  let visitorSession = session
  if (!visitorSession?.user.is_anonymous) {
    const { data, error } = await client.auth.signInAnonymously()
    if (error || !data.session) throw new Error('No se pudo abrir la invitación. Inténtalo en unos minutos.')
    visitorSession = data.session
  }

  const { data: archivePath, error: readError } = await client.rpc('nh_claim_archive', {
    gift_id: id,
    invitation_code: invitationCode,
  })
  if (readError) throw new Error('No se pudo verificar el regalo. Inténtalo nuevamente.')
  if (archivePath === 'wait') throw new Error('Hubo varios intentos. Espera unos minutos antes de volver a probar.')
  if (typeof archivePath !== 'string') throw new Error('El código es incorrecto o el regalo ya no está disponible.')

  const url = new URL(`/storage/v1/object/authenticated/${bucket}/${archivePath}`, projectUrl)
  const response = await fetch(url, {
    cache: 'no-store',
    headers: {
      apikey: publishableKey!,
      Authorization: `Bearer ${visitorSession.access_token}`,
    },
  }).catch(() => null)
  if (!response?.ok) throw new Error('No se pudo descargar el regalo. Inténtalo nuevamente.')
  return response.blob()
}
