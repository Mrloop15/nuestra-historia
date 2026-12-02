import { useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import {
  ArrowDown, ArrowUp, BookHeart, Check, CircleAlert, Download, Eye, Heart, House, ImagePlus, Images,
  Link2, Mail, Plus, Trash2, Upload, X,
} from 'lucide-react'
import { maxContentBytes, maxManifestBytes, maxMemoryCount, maxPhotoCount } from './archive'
import { makeId, preparePhoto } from './model'
import type { Gift, Memory, Photo } from './model'
import DatePicker from './DatePicker'
import './editor.css'

type EditorProps = {
  gift: Gift
  setGift: Dispatch<SetStateAction<Gift>>
  onPreview: () => void
  onExport: () => void
  onImport: (archive: File) => void
  onPublish: () => void
  status: string
  saveState?: 'saving' | 'saved' | 'error'
  homeShowsGift: boolean
  onApplyHome: () => void
  onRestoreHome: () => void
  busy: boolean
  demo: boolean
  onStart: () => void
}

const sections = [
  { id: 'cover', label: 'Portada', icon: Heart },
  { id: 'memories', label: 'Recuerdos', icon: Images },
  { id: 'letter', label: 'Carta', icon: Mail },
  { id: 'photos', label: 'Fotos', icon: ImagePlus },
] as const

type Section = (typeof sections)[number]['id']

function moveItem<T>(items: T[], index: number, direction: -1 | 1) {
  const next = [...items]
  const target = index + direction
  if (index < 0 || target < 0 || target >= next.length) return items
  next[index] = items[target]
  next[target] = items[index]
  return next
}

function estimatedPhotoBytes(photo: Photo) {
  return Math.ceil((photo.src.length - photo.src.indexOf(',') - 1) * 3 / 4)
}

function PhotoPicker({ photos, selected, onPick, onOpenLibrary }: {
  photos: Photo[]
  selected: string[]
  onPick: (id: string) => void
  onOpenLibrary: () => void
}) {
  if (!photos.length) {
    return (
      <div className="editor-empty editor-empty--small">
        <Images size={22} aria-hidden="true" />
        <p>Añade fotos a tu biblioteca para usarlas aquí.</p>
        <button className="editor-button editor-button--plain" type="button" onClick={onOpenLibrary}>
          Ir a fotos
        </button>
      </div>
    )
  }

  return (
    <div className="editor-photo-picker">
      {photos.map((photo, index) => {
        const chosen = selected.includes(photo.id)
        return (
          <button
            key={photo.id}
            className="editor-photo-option"
            type="button"
            aria-label={photo.alt || `Foto ${index + 1}`}
            aria-pressed={chosen}
            onClick={() => onPick(photo.id)}
          >
            <img src={photo.src} alt="" loading="lazy" />
            {chosen && <span className="editor-photo-check"><Check size={14} aria-hidden="true" /></span>}
          </button>
        )
      })}
    </div>
  )
}

function PhotoField({ label, photos, selected, onPick, onOpenLibrary }: {
  label: string
  photos: Photo[]
  selected: string | null
  onPick: (id: string | null) => void
  onOpenLibrary: () => void
}) {
  const photo = photos.find((item) => item.id === selected)
  return (
    <div className="editor-photo-field">
      <div className="editor-field-heading">
        <h3>{label}</h3>
        {photo && (
          <button className="editor-button editor-button--plain" type="button" onClick={() => onPick(null)}>
            <X size={14} aria-hidden="true" /> Quitar foto
          </button>
        )}
      </div>
      {photo && <img className="editor-photo-feature" src={photo.src} alt={photo.alt} />}
      <PhotoPicker
        photos={photos}
        selected={selected ? [selected] : []}
        onPick={(id) => onPick(id === selected ? null : id)}
        onOpenLibrary={onOpenLibrary}
      />
    </div>
  )
}

export default function Editor({
  gift, setGift, onPreview, onExport, onImport, onPublish, status, saveState, busy, demo, onStart,
  homeShowsGift, onApplyHome, onRestoreHome,
}: EditorProps) {
  const [section, setSection] = useState<Section>('cover')
  const [memoryId, setMemoryId] = useState<string>()
  const [confirm, setConfirm] = useState<{ type: 'memory' | 'photo'; id: string }>()
  const [uploadState, setUploadState] = useState('')
  const [uploading, setUploading] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)
  const archiveInput = useRef<HTMLInputElement>(null)
  const waiting = busy || uploading
  const memory = gift.memories.find((item) => item.id === memoryId) ?? gift.memories[0]
  const memoryIndex = memory ? gift.memories.indexOf(memory) : -1
  const memoryLimitReached = gift.memories.length >= maxMemoryCount
  const photoLimitReached = gift.photos.length >= maxPhotoCount

  function selectSection(next: Section) {
    setSection(next)
    setConfirm(undefined)
  }

  function updateGift(change: Partial<Gift>) {
    setGift((current) => ({ ...current, ...change }))
  }

  function updateMemory(id: string, patch: (item: Memory) => Memory) {
    setGift((current) => ({
      ...current,
      memories: current.memories.map((item) => item.id === id ? patch(item) : item),
    }))
  }

  function setMemoryField(id: string, field: 'title' | 'date' | 'description', value: string) {
    updateMemory(id, (item) => ({ ...item, [field]: value }))
  }

  function addMemory() {
    const item = { id: makeId(), title: '', date: '', description: '', photoIds: [] }
    setGift((current) => ({ ...current, memories: [...current.memories, item] }))
    setMemoryId(item.id)
    setConfirm(undefined)
  }

  function removeMemory(id: string) {
    setGift((current) => ({ ...current, memories: current.memories.filter((item) => item.id !== id) }))
    setConfirm(undefined)
  }

  function removePhoto(id: string) {
    setGift((current) => ({
      ...current,
      photos: current.photos.filter((photo) => photo.id !== id),
      coverPhotoId: current.coverPhotoId === id ? null : current.coverPhotoId,
      letterPhotoId: current.letterPhotoId === id ? null : current.letterPhotoId,
      memories: current.memories.map((item) => ({
        ...item,
        photoIds: item.photoIds.filter((photoId) => photoId !== id),
      })),
    }))
    setConfirm(undefined)
  }

  async function addPhotos(files: File[]) {
    if (!files.length) return
    setUploading(true)
    setUploadState('Preparando las fotos…')
    const photos: Photo[] = []
    const failures: string[] = []
    let photoBytes = gift.photos.reduce((sum, photo) => sum + estimatedPhotoBytes(photo), 0)
    for (const file of files) {
      try {
        if (photos.length + gift.photos.length >= maxPhotoCount) {
          throw new Error(`Puedes guardar hasta ${maxPhotoCount} fotos por regalo.`)
        }
        const photo = await preparePhoto(file)
        const size = estimatedPhotoBytes(photo)
        if (photoBytes + size > maxContentBytes - maxManifestBytes) {
          throw new Error('El regalo alcanzó su límite de espacio. Quita una foto para agregar otra.')
        }
        photoBytes += size
        photos.push(photo)
      } catch (error) {
        failures.push(error instanceof Error ? error.message : 'No pudimos abrir la foto.')
      }
    }
    if (photos.length) {
      setGift((current) => current.id === gift.id ? { ...current, photos: [...current.photos, ...photos] } : current)
    }
    const success = photos.length === 1 ? 'Se agregó 1 foto.' : `Se agregaron ${photos.length} fotos.`
    const summary = [
      photos.length ? success : '',
      failures.length ? `${failures.length} ${failures.length === 1 ? 'foto pendiente.' : 'fotos pendientes.'} ${failures[0]}` : '',
    ]
    setUploadState(summary.filter(Boolean).join(' '))
    setUploading(false)
  }

  return (
    <main className="editor" id="contenido">
      <section className="editor-intro" aria-labelledby="editor-title">
        <div>
          <h1 id="editor-title">Prepara tu regalo</h1>
          <p>Elige una foto de ustedes, reúne sus recuerdos y escribe unas palabras para el final.</p>
        </div>
        <div className="editor-intro-actions">
          <button type="button" className="editor-button editor-button--outline" onClick={onPreview} disabled={waiting}>
            <Eye size={18} aria-hidden="true" /> Vista previa
          </button>
          {!demo && saveState && (
            <p className="editor-save-status" data-state={saveState} role="status" aria-live="polite">
              {saveState === 'saved' && <><Check size={15} aria-hidden="true" /> Guardado en este dispositivo</>}
              {saveState === 'saving' && 'Guardando cambios…'}
              {saveState === 'error' && <><CircleAlert size={15} aria-hidden="true" /> No se pudo guardar el borrador</>}
            </p>
          )}
        </div>
      </section>

      {demo && (
        <div className="editor-demo-banner">
          <p>Estás viendo un ejemplo. Crea tu regalo para agregar tus propias fotos y textos.</p>
          <button type="button" className="editor-button editor-button--primary" onClick={onStart} disabled={waiting}>
            <Heart size={16} aria-hidden="true" /> Crear mi regalo
          </button>
        </div>
      )}

      <nav className="editor-tabs" aria-label="Apartados del editor">
        {sections.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-pressed={section === id} onClick={() => selectSection(id)}>
            <Icon size={18} aria-hidden="true" /> {label}
          </button>
        ))}
      </nav>

      <fieldset className="editor-content" disabled={waiting || demo} aria-label={sections.find((item) => item.id === section)?.label}>
        {section === 'cover' && (
          <div className="editor-columns">
            <div className="editor-fields">
              <div className="editor-panel-heading">
                <h2>Portada</h2>
                <p>Es lo primero que verá tu pareja al abrir el enlace.</p>
              </div>
              <label>
                Título del regalo
                <input value={gift.title} maxLength={90} placeholder="Nuestra historia" onChange={(event) => updateGift({ title: event.target.value })} />
              </label>
              <label>
                Para quién es
                <input value={gift.recipient} maxLength={90} placeholder="Su nombre o apodo" onChange={(event) => updateGift({ recipient: event.target.value })} />
              </label>
              <label>
                Dedicatoria
                <textarea value={gift.dedication} maxLength={400} rows={3} placeholder="Hay momentos contigo que quiero guardar para siempre." onChange={(event) => updateGift({ dedication: event.target.value })} />
              </label>
            </div>
            <PhotoField
              label="Foto de portada"
              photos={gift.photos}
              selected={gift.coverPhotoId}
              onPick={(id) => updateGift({ coverPhotoId: id })}
              onOpenLibrary={() => selectSection('photos')}
            />
          </div>
        )}

        {section === 'memories' && (
          <div className="editor-memory-panel">
            <div className="editor-field-heading editor-panel-heading">
              <div>
                <h2>Recuerdos</h2>
                <p>{memoryLimitReached ? `Ya agregaste ${maxMemoryCount} recuerdos.` : 'Arma el recorrido en el orden en que quieras contarlo.'}</p>
              </div>
              <button type="button" className="editor-button editor-button--outline" onClick={addMemory} disabled={memoryLimitReached}>
                <Plus size={17} aria-hidden="true" /> Añadir recuerdo
              </button>
            </div>

            {!memory && (
              <div className="editor-empty">
                <Heart size={26} aria-hidden="true" />
                <p>Agrega un primer recuerdo, como el día en que se conocieron.</p>
              </div>
            )}

            {memory && (
              <div className="editor-memory-layout">
                <ol className="editor-memory-list">
                  {gift.memories.map((item, index) => {
                    const photo = gift.photos.find((entry) => entry.id === item.photoIds[0])
                    return (
                      <li key={item.id}>
                        <button type="button" aria-pressed={memory.id === item.id} onClick={() => {
                          setMemoryId(item.id)
                          setConfirm(undefined)
                        }}>
                          {photo ? <img src={photo.src} alt="" loading="lazy" /> : <span className="editor-memory-icon"><Heart size={15} aria-hidden="true" /></span>}
                          <span>{item.title || `Recuerdo ${index + 1}`}</span>
                        </button>
                      </li>
                    )
                  })}
                </ol>

                <div className="editor-memory-card">
                  <div className="editor-field-heading editor-card-heading">
                    <h3>{memory.title || `Recuerdo ${memoryIndex + 1}`}</h3>
                    <div className="editor-icon-actions">
                      <button type="button" className="editor-icon-button" aria-label="Mover recuerdo hacia arriba" disabled={memoryIndex === 0} onClick={() => setGift((current) => ({ ...current, memories: moveItem(current.memories, current.memories.findIndex((item) => item.id === memory.id), -1) }))}>
                        <ArrowUp size={16} aria-hidden="true" />
                      </button>
                      <button type="button" className="editor-icon-button" aria-label="Mover recuerdo hacia abajo" disabled={memoryIndex === gift.memories.length - 1} onClick={() => setGift((current) => ({ ...current, memories: moveItem(current.memories, current.memories.findIndex((item) => item.id === memory.id), 1) }))}>
                        <ArrowDown size={16} aria-hidden="true" />
                      </button>
                      <button type="button" className="editor-icon-button" aria-label="Eliminar recuerdo" onClick={() => setConfirm({ type: 'memory', id: memory.id })}>
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {confirm?.type === 'memory' && confirm.id === memory.id && (
                    <div className="editor-confirm">
                      <p>¿Eliminar este recuerdo? Sus fotos seguirán en tu biblioteca.</p>
                      <button type="button" className="editor-button editor-button--plain" onClick={() => setConfirm(undefined)}>Cancelar</button>
                      <button type="button" className="editor-button editor-button--primary" onClick={() => removeMemory(memory.id)}>Eliminar</button>
                    </div>
                  )}

                  <div className="editor-columns">
                    <div className="editor-fields">
                      <label>
                        Título
                        <input value={memory.title} maxLength={100} placeholder="Nuestra primera salida" onChange={(event) => setMemoryField(memory.id, 'title', event.target.value)} />
                      </label>
                      <DatePicker key={memory.id} value={memory.date} onChange={date => setMemoryField(memory.id, 'date', date)} />
                      <label>
                        Lo que quieres contar
                        <textarea value={memory.description} maxLength={1000} rows={4} placeholder="Lo que más recuerdo de ese día…" onChange={(event) => setMemoryField(memory.id, 'description', event.target.value)} />
                      </label>
                    </div>

                    <div className="editor-photo-field">
                      <div className="editor-field-heading"><h3>Fotos del recuerdo</h3></div>
                      <PhotoPicker
                        photos={gift.photos}
                        selected={memory.photoIds}
                        onOpenLibrary={() => selectSection('photos')}
                        onPick={(id) => updateMemory(memory.id, (item) => ({
                          ...item,
                          photoIds: item.photoIds.includes(id) ? item.photoIds.filter((entry) => entry !== id) : [...item.photoIds, id],
                        }))}
                      />
                      {memory.photoIds.length > 0 && (
                        <ol className="editor-photo-order" aria-label="Orden de las fotos del recuerdo">
                          {memory.photoIds.map((id, index) => {
                            const photo = gift.photos.find((item) => item.id === id)
                            if (!photo) return null
                            return (
                              <li key={id}>
                                <img src={photo.src} alt="" loading="lazy" />
                                <span>{photo.alt || `Foto ${index + 1}`}</span>
                                <div className="editor-icon-actions">
                                  <button type="button" className="editor-icon-button" aria-label={`Subir foto ${index + 1}`} disabled={index === 0} onClick={() => updateMemory(memory.id, (item) => ({ ...item, photoIds: moveItem(item.photoIds, item.photoIds.indexOf(id), -1) }))}>
                                    <ArrowUp size={15} aria-hidden="true" />
                                  </button>
                                  <button type="button" className="editor-icon-button" aria-label={`Bajar foto ${index + 1}`} disabled={index === memory.photoIds.length - 1} onClick={() => updateMemory(memory.id, (item) => ({ ...item, photoIds: moveItem(item.photoIds, item.photoIds.indexOf(id), 1) }))}>
                                    <ArrowDown size={15} aria-hidden="true" />
                                  </button>
                                </div>
                              </li>
                            )
                          })}
                        </ol>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {section === 'letter' && (
          <div className="editor-columns">
            <div className="editor-fields">
              <div className="editor-panel-heading">
                <h2>Carta</h2>
                <p>Este mensaje aparecerá cuando tu pareja abra el sobre.</p>
              </div>
              <label>
                Tu mensaje
                <textarea value={gift.letter} maxLength={8000} rows={9} placeholder="Feliz cumpleaños, amor…" onChange={(event) => updateGift({ letter: event.target.value })} />
              </label>
            </div>
            <PhotoField
              label="Foto de la carta"
              photos={gift.photos}
              selected={gift.letterPhotoId}
              onPick={(id) => updateGift({ letterPhotoId: id })}
              onOpenLibrary={() => selectSection('photos')}
            />
          </div>
        )}

        {section === 'photos' && (
          <div>
            <div className="editor-field-heading editor-panel-heading">
              <div>
                <h2>Biblioteca de fotos</h2>
                <p>{photoLimitReached ? `Ya agregaste ${maxPhotoCount} fotos.` : 'Agrega fotos desde tu dispositivo y úsalas en varios apartados.'}</p>
              </div>
              <button type="button" className="editor-button editor-button--primary" onClick={() => photoInput.current?.click()} disabled={photoLimitReached}>
                <ImagePlus size={18} aria-hidden="true" /> Añadir fotos
              </button>
              <input ref={photoInput} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? [])
                event.currentTarget.value = ''
                void addPhotos(files)
              }} />
            </div>

            <p className="editor-upload-status" role="status">{uploadState}</p>

            {!gift.photos.length && (
              <div className="editor-empty">
                <Images size={30} aria-hidden="true" />
                <p>Elige la primera foto que quieres incluir en el regalo.</p>
              </div>
            )}

            {gift.photos.length > 0 && (
              <ul className="editor-library">
                {gift.photos.map((photo, index) => (
                  <li key={photo.id}>
                    <img src={photo.src} alt={photo.alt} loading="lazy" />
                    <div className="editor-library-card-body">
                      <label>
                        Descripción de la foto
                        <input value={photo.alt} maxLength={130} placeholder={`Foto ${index + 1}`} onChange={(event) => {
                          const alt = event.target.value
                          setGift((current) => ({ ...current, photos: current.photos.map((item) => item.id === photo.id ? { ...item, alt } : item) }))
                        }} />
                      </label>
                      <button type="button" className="editor-icon-button" aria-label={`Eliminar ${photo.alt || `foto ${index + 1}`}`} onClick={() => setConfirm({ type: 'photo', id: photo.id })}>
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                    {confirm?.type === 'photo' && confirm.id === photo.id && (
                      <div className="editor-confirm">
                        <p>¿Quitar esta foto de la biblioteca y de todos los apartados?</p>
                        <button type="button" className="editor-button editor-button--plain" onClick={() => setConfirm(undefined)}>Cancelar</button>
                        <button type="button" className="editor-button editor-button--primary" onClick={() => removePhoto(photo.id)}>Eliminar</button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </fieldset>

      <section className="editor-home-settings" aria-labelledby="editor-home-title">
        <div className="editor-home-copy">
          <h2 id="editor-home-title">Página de inicio</h2>
          <p>{homeShowsGift
            ? 'El inicio muestra la última versión que elegiste. Puedes actualizarla o volver al álbum de ejemplo.'
            : 'El inicio muestra el álbum de ejemplo. Cuando tu borrador esté listo, puedes mostrarlo en su lugar.'}</p>
        </div>
        <div className="editor-home-actions">
          <button type="button" className="editor-button editor-button--primary" onClick={onApplyHome} disabled={waiting || demo}>
            <House size={17} aria-hidden="true" /> {homeShowsGift ? 'Actualizar el inicio' : 'Mostrar mi regalo en el inicio'}
          </button>
          {homeShowsGift && (
            <button type="button" className="editor-button editor-button--outline" onClick={onRestoreHome} disabled={waiting}>
              <BookHeart size={17} aria-hidden="true" /> Volver al ejemplo
            </button>
          )}
        </div>
      </section>

      <div className="editor-tools">
        <div className="editor-status" role="status" aria-live="polite">{status}</div>
        <div className="editor-tool-buttons">
          <input ref={archiveInput} type="file" accept=".zip,application/zip" hidden onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) onImport(file)
          }} />
          <button type="button" className="editor-button editor-button--plain" onClick={() => archiveInput.current?.click()} disabled={waiting}>
            <Upload size={17} aria-hidden="true" /> Importar regalo
          </button>
          <button type="button" className="editor-button editor-button--outline" onClick={onExport} disabled={waiting || demo}>
            <Download size={17} aria-hidden="true" /> Exportar regalo
          </button>
          <button type="button" className="editor-button editor-button--primary" onClick={onPublish} disabled={waiting || demo}>
            <Link2 size={17} aria-hidden="true" /> Compartir regalo
          </button>
        </div>
      </div>
    </main>
  )
}
