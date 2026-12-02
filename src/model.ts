export type Photo = {
  id: string
  src: string
  alt: string
}

export type Memory = {
  id: string
  title: string
  date: string
  description: string
  photoIds: string[]
}

export type Gift = {
  id: string
  title: string
  recipient: string
  dedication: string
  coverPhotoId: string | null
  memories: Memory[]
  letter: string
  letterPhotoId: string | null
  photos: Photo[]
}

const databaseName = 'nuestra-historia'
const draftsStore = 'drafts'
const currentDraft = 'current'
const homeSnapshot = 'home'
const maxUploadSize = 40 * 1024 * 1024
const maxPhotoEdge = 1600
const photoTypes = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
  'image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence',
])

let databasePromise: Promise<IDBDatabase> | undefined

export function makeId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()

  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function createGift(): Gift {
  return {
    id: makeId(),
    title: 'Nuestra historia',
    recipient: '',
    dedication: '',
    coverPhotoId: null,
    memories: [],
    letter: '',
    letterPhotoId: null,
    photos: [],
  }
}

function openDatabase(): Promise<IDBDatabase> {
  databasePromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)

    request.onupgradeneeded = () => {
      request.result.createObjectStore(draftsStore)
    }
    request.onsuccess = () => {
      const database = request.result
      database.onversionchange = () => {
        database.close()
        databasePromise = undefined
      }
      resolve(database)
    }
    request.onerror = () => reject(request.error)
  }).catch(() => {
    databasePromise = undefined
    throw new Error('No se pudo abrir el almacenamiento del dispositivo.')
  })

  return databasePromise
}

export async function loadWorkspace(): Promise<{ draft: Gift | null; homeGift: Gift | null }> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(draftsStore, 'readonly')
    const store = transaction.objectStore(draftsStore)
    const draft = store.get(currentDraft)
    const homeGift = store.get(homeSnapshot)
    transaction.oncomplete = () => resolve({ draft: draft.result ?? null, homeGift: homeGift.result ?? null })
    transaction.onabort = () => reject(new Error('No se pudo abrir el regalo guardado en este dispositivo.'))
  })
}

export async function saveDraft(gift: Gift): Promise<void> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(draftsStore, 'readwrite')
    transaction.objectStore(draftsStore).put(gift, currentDraft)
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(new Error('No se pudo guardar el borrador. Revisa el espacio del dispositivo.'))
  })
}

export async function saveHomeGift(gift: Gift | null): Promise<void> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(draftsStore, 'readwrite')
    transaction.objectStore(draftsStore).put(gift, homeSnapshot)
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(new Error('No se pudo actualizar la página de inicio. Revisa el espacio del dispositivo.'))
  })
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('No se pudo abrir esta foto. Prueba con una copia en JPG o PNG.'))
    image.src = url
  })
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('No se pudo leer la foto optimizada.'))
    reader.readAsDataURL(blob)
  })
}

function makeJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('No se pudo optimizar la foto.'))
    }, 'image/jpeg', quality)
  })
}

export async function preparePhoto(file: File): Promise<Photo> {
  const hasKnownExtension = /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(file.name)
  const hasGenericType = !file.type || file.type === 'application/octet-stream'
  if (!photoTypes.has(file.type) && !(hasGenericType && hasKnownExtension)) {
    throw new Error('Elige una imagen JPG, PNG, WebP, GIF, AVIF, HEIC o HEIF.')
  }
  if (!file.size || file.size > maxUploadSize) {
    throw new Error('Elige una foto válida de hasta 40 MB.')
  }

  const url = URL.createObjectURL(file)
  const canvas = document.createElement('canvas')
  try {
    const image = await loadImage(url)
    const largestEdge = Math.max(image.naturalWidth, image.naturalHeight)
    const scale = Math.min(1, maxPhotoEdge / largestEdge)
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))

    const context = canvas.getContext('2d', { alpha: false })
    if (!context || !largestEdge) throw new Error('No se pudo preparar la foto.')

    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)

    let output = await makeJpeg(canvas, 0.82)
    if (output.size > 1024 * 1024) output = await makeJpeg(canvas, 0.7)

    return { id: makeId(), src: await readAsDataUrl(output), alt: '' }
  } finally {
    URL.revokeObjectURL(url)
    canvas.width = 0
    canvas.height = 0
  }
}
