import { strFromU8, strToU8, unzip, zip } from 'fflate'
import type { Unzipped, Zippable } from 'fflate'
import type { Gift, Memory, Photo } from './model'

type PhotoExtension = 'jpg' | 'png' | 'webp'
type ArchivePhoto = Omit<Photo, 'src'> & { extension: PhotoExtension }
type ArchiveGift = Omit<Gift, 'photos'> & { photos: ArchivePhoto[] }

const manifestPath = 'regalo.json'
export const maxPhotoCount = 100
export const maxMemoryCount = 60
export const maxManifestBytes = 1024 * 1024
const maxImageBytes = 2 * 1024 * 1024
export const maxContentBytes = 42 * 1024 * 1024
const maxArchiveBytes = 44 * 1024 * 1024
const validId = /^[A-Za-z0-9_-]{1,64}$/
const validPhotoPath = /^fotos\/[A-Za-z0-9_-]{1,64}\.(jpg|png|webp)$/
const mediaTypes = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const

function invalidArchive(): Error {
  return new Error('El archivo no contiene un regalo de Nuestra historia válido.')
}

function photoPath(photo: ArchivePhoto): string {
  return `fotos/${photo.id}.${photo.extension}`
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw invalidArchive()
  return value as Record<string, unknown>
}

function id(value: unknown): string {
  if (typeof value !== 'string' || !validId.test(value)) throw invalidArchive()
  return value
}

function optionalId(value: unknown): string | null {
  return value === null ? null : id(value)
}

function string(value: unknown, maxLength: number): string {
  if (typeof value !== 'string' || value.length > maxLength) throw invalidArchive()
  return value
}

function items(value: unknown, maxItems: number): unknown[] {
  if (!Array.isArray(value) || value.length > maxItems) throw invalidArchive()
  return value
}

function photoExtension(value: unknown): PhotoExtension {
  if (value === 'jpg' || value === 'png' || value === 'webp') return value
  throw invalidArchive()
}

function parseManifest(value: unknown): ArchiveGift {
  const manifest = record(value)
  if (manifest.version !== 1) throw invalidArchive()

  const gift = record(manifest.gift)
  const photos = items(gift.photos, maxPhotoCount).map((entry): ArchivePhoto => {
    const photo = record(entry)
    return { id: id(photo.id), alt: string(photo.alt, 500), extension: photoExtension(photo.extension) }
  })
  const photoIds = new Set(photos.map((photo) => photo.id))
  if (photoIds.size !== photos.length) throw invalidArchive()

  const memories = items(gift.memories, maxMemoryCount).map((entry): Memory => {
    const memory = record(entry)
    const references = items(memory.photoIds, maxPhotoCount).map(id)
    if (new Set(references).size !== references.length || references.some((reference) => !photoIds.has(reference))) {
      throw invalidArchive()
    }
    return {
      id: id(memory.id),
      title: string(memory.title, 250),
      date: string(memory.date, 100),
      description: string(memory.description, 10000),
      photoIds: references,
    }
  })
  if (new Set(memories.map((memory) => memory.id)).size !== memories.length) throw invalidArchive()

  const coverPhotoId = optionalId(gift.coverPhotoId)
  const letterPhotoId = optionalId(gift.letterPhotoId)
  if ((coverPhotoId && !photoIds.has(coverPhotoId)) || (letterPhotoId && !photoIds.has(letterPhotoId))) {
    throw invalidArchive()
  }

  return {
    id: id(gift.id),
    title: string(gift.title, 250),
    recipient: string(gift.recipient, 250),
    dedication: string(gift.dedication, 10000),
    coverPhotoId,
    memories,
    letter: string(gift.letter, 40000),
    letterPhotoId,
    photos,
  }
}

function matchesPhotoFormat(bytes: Uint8Array, extension: PhotoExtension): boolean {
  if (bytes.length < 12 || bytes.length > maxImageBytes) return false
  if (extension === 'jpg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff &&
      bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9
  }
  if (extension === 'png') {
    return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte)
  }
  return strFromU8(bytes.subarray(0, 4), true) === 'RIFF' && strFromU8(bytes.subarray(8, 12), true) === 'WEBP'
}

function photoFromDataUrl(photo: Photo): { metadata: ArchivePhoto; bytes: Uint8Array } {
  if (photo.src.length > Math.ceil(maxImageBytes / 3) * 4 + 40) {
    throw new Error('Una foto supera el tamaño permitido para el respaldo.')
  }
  const image = /^data:image\/(jpeg|png|webp);base64,([\w+/=]+)$/.exec(photo.src)
  if (!image) throw new Error('Vuelve a adjuntar las fotos que quieres incluir en el respaldo.')

  const extension = image[1] === 'jpeg' ? 'jpg' : photoExtension(image[1])
  const binary = atob(image[2])
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
  if (!matchesPhotoFormat(bytes, extension)) throw new Error('Una foto del regalo está dañada.')

  return { metadata: { id: id(photo.id), alt: photo.alt, extension }, bytes }
}

function asDataUrl(bytes: Uint8Array, extension: PhotoExtension): string {
  const segments: string[] = []
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    segments.push(String.fromCharCode(...bytes.subarray(offset, offset + 0x8000)))
  }
  return `data:${mediaTypes[extension]};base64,${btoa(segments.join(''))}`
}

export async function exportGift(gift: Gift): Promise<Blob> {
  if (gift.photos.length > maxPhotoCount || gift.memories.length > maxMemoryCount) {
    throw new Error('Un regalo admite hasta 100 fotos y 60 recuerdos.')
  }

  const files: Zippable = {}
  const photos: ArchivePhoto[] = []
  let imageBytes = 0
  for (const photo of gift.photos) {
    const { metadata, bytes } = photoFromDataUrl(photo)
    imageBytes += bytes.length
    if (imageBytes > maxContentBytes) throw new Error('Reduce la cantidad de fotos para guardar el respaldo.')
    files[photoPath(metadata)] = bytes
    photos.push(metadata)
  }

  const document = parseManifest({ version: 1, gift: { ...gift, photos } })
  const manifest = strToU8(JSON.stringify({ version: 1, gift: document }))
  if (manifest.length > maxManifestBytes || imageBytes + manifest.length > maxContentBytes) {
    throw new Error('El regalo supera el tamaño permitido para el respaldo.')
  }
  files[manifestPath] = manifest

  return new Promise((resolve, reject) => {
    zip(files, { level: 0 }, (error, bytes) => {
      if (error) reject(new Error('No se pudo preparar el respaldo.'))
      else resolve(new Blob([bytes.slice().buffer], { type: 'application/zip' }))
    })
  })
}

async function unpack(archive: Blob): Promise<Unzipped> {
  if (!archive.size || archive.size > maxArchiveBytes) throw invalidArchive()
  const compressed = new Uint8Array(await archive.arrayBuffer())

  return new Promise((resolve, reject) => {
    const seen = new Set<string>()
    let declaredSize = 0
    let invalidEntry = false

    unzip(compressed, {
      filter: (entry) => {
        const isManifest = entry.name === manifestPath
        const isPhoto = validPhotoPath.test(entry.name)
        const maxEntrySize = isManifest ? maxManifestBytes : maxImageBytes
        if (invalidEntry || (!isManifest && !isPhoto) || seen.has(entry.name) || seen.size > maxPhotoCount ||
          entry.originalSize === 0 || entry.originalSize > maxEntrySize ||
          declaredSize + entry.originalSize > maxContentBytes) {
          invalidEntry = true
          return false
        }
        declaredSize += entry.originalSize
        seen.add(entry.name)
        return true
      },
    }, (error, files) => {
      if (error || invalidEntry) reject(invalidArchive())
      else resolve(files)
    })
  })
}

export async function importGift(archive: Blob): Promise<Gift> {
  const files = await unpack(archive)
  const manifest = files[manifestPath]
  if (!manifest || manifest.length > maxManifestBytes) throw invalidArchive()

  let parsed: unknown
  try {
    parsed = JSON.parse(strFromU8(manifest))
  } catch {
    throw invalidArchive()
  }

  const gift = parseManifest(parsed)
  if (Object.keys(files).length !== gift.photos.length + 1) throw invalidArchive()

  let totalBytes = manifest.length
  const photos = gift.photos.map((photo): Photo => {
    const bytes = files[photoPath(photo)]
    if (!bytes || !matchesPhotoFormat(bytes, photo.extension)) throw invalidArchive()
    totalBytes += bytes.length
    if (totalBytes > maxContentBytes) throw invalidArchive()
    return { id: photo.id, alt: photo.alt, src: asDataUrl(bytes, photo.extension) }
  })

  return { ...gift, photos }
}
