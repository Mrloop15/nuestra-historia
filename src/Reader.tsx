import { Camera, ChevronLeft, ChevronRight, Heart, Images, Mail, Pencil, X, ZoomIn } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Gift, Photo } from './model'

function dateLabel(date: string) {
  if (!date) return ''
  const parsed = new Date(`${date}T12:00:00`)
  return Number.isNaN(parsed.getTime()) ? '' : new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' }).format(parsed)
}

export function scrollToPart(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
}

function Lightbox({ photos, initialIndex, onClose }: { photos: Photo[]; initialIndex: number; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [index, setIndex] = useState(initialIndex)
  const move = (step: number) => setIndex(value => (value + step + photos.length) % photos.length)
  const photo = photos[index]

  useEffect(() => { dialog.current?.showModal() }, [])

  return (
    <dialog className="lightbox" ref={dialog} onClose={onClose} onClick={event => { if (event.target === event.currentTarget) onClose() }}
      onKeyDown={event => {
        if (event.key === 'ArrowLeft') move(-1)
        if (event.key === 'ArrowRight') move(1)
      }} aria-label="Fotos del recuerdo">
      <div className="lightbox-inner">
        <button type="button" className="lightbox-close icon-button" autoFocus aria-label="Cerrar foto" onClick={onClose}><X size={24} /></button>
        <img src={photo.src} alt={photo.alt} />
        {photos.length > 1 && (
          <div className="lightbox-pagination">
            <button type="button" className="icon-button" aria-label="Foto anterior" onClick={() => move(-1)}><ChevronLeft size={21} /></button>
            <span aria-live="polite">{index + 1} / {photos.length}</span>
            <button type="button" className="icon-button" aria-label="Foto siguiente" onClick={() => move(1)}><ChevronRight size={21} /></button>
          </div>
        )}
      </div>
    </dialog>
  )
}

const particles = Array.from({ length: 18 }, (_, index) => ({
  left: `${3 + (index * 37 % 94)}%`,
  '--delay': `${index * 44}ms`,
  '--drift': `${(index * 17 % 126) - 64}px`,
  '--spin': `${(index * 19 % 110) - 55}deg`,
  '--size': `${12 + (index * 7 % 22)}px`,
  '--color': ['#b35e6d', '#f5a2a5', '#f2d5bd', '#9a3f56'][index % 4],
}) as CSSProperties)

export default function Reader({ gift, example = false, onEdit }: { gift: Gift; example?: boolean; onEdit?: () => void }) {
  const [burst, setBurst] = useState(0)
  const [letterOpen, setLetterOpen] = useState(false)
  const [gallery, setGallery] = useState<Photo[] | null>(null)
  const photoMap = new Map(gift.photos.map(photo => [photo.id, photo]))
  const cover = gift.coverPhotoId ? photoMap.get(gift.coverPhotoId) : undefined
  const letterPhoto = gift.letterPhotoId ? photoMap.get(gift.letterPhotoId) : undefined
  const hasMemories = gift.memories.length > 0
  const coverTitle = gift.title.trim() || 'Nuestra historia'

  useEffect(() => {
    if (!burst) return
    const timer = window.setTimeout(() => setBurst(0), 3000)
    return () => window.clearTimeout(timer)
  }, [burst])

  function celebrate() {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) setBurst(Date.now())
  }

  return (
    <main id="contenido" className="reader">
      <section id="portada" className="cover page-width" aria-labelledby="cover-title">
        <div className="cover-copy">
          <div className="cover-kicker"><Heart size={15} />{gift.recipient.trim() ? `Para ${gift.recipient.trim()}` : 'Un regalo de cumpleaños'}</div>
          <h1 id="cover-title">{coverTitle === 'Nuestra historia' ? <>Nuestra<br /><em>historia</em></> : coverTitle}</h1>
          {gift.dedication && <p>{gift.dedication}</p>}
          <button className="button cover-button" type="button" onClick={() => { celebrate(); scrollToPart(hasMemories ? 'recuerdos' : 'carta') }}>
            Abrir mi regalo <Heart size={17} aria-hidden="true" />
          </button>
        </div>
        <div className="cover-art">
          <span className="cover-star cover-star-top" aria-hidden="true">✧</span>
          <span className="cover-star cover-star-bottom" aria-hidden="true">✧</span>
          <div className="cover-paper-back" aria-hidden="true" />
          <figure className="cover-print">
            {cover ? <img src={cover.src} alt={cover.alt} fetchPriority="high" /> : <div className="cover-placeholder"><Heart size={72} strokeWidth={0.7} aria-hidden="true" /></div>}
            <figcaption>{example ? 'Qué suerte coincidir.' : (gift.recipient.trim() ? `Con cariño, para ${gift.recipient.trim()}.` : 'Para ti, con cariño.')}</figcaption>
          </figure>
        </div>
      </section>

      {hasMemories && (
        <section id="recuerdos" className="memories page-width" aria-labelledby="memories-title">
          <div className="section-heading">
            <div className="section-kicker"><span /> <Camera size={16} /> Álbum <span /></div>
            <h2 id="memories-title">Recuerdos de <em>nosotros</em></h2>
            {example && <p>Algunos días que guardo con especial cariño.</p>}
          </div>
          <div className="memory-grid">
            {gift.memories.map(memory => {
              const photos = memory.photoIds.map(id => photoMap.get(id)).filter((photo): photo is Photo => Boolean(photo))
              const firstPhoto = photos[0]
              const date = dateLabel(memory.date)
              return <article key={memory.id} className="memory-card">
                {firstPhoto ? (
                  <button type="button" className="memory-image" aria-label={`Ver fotos de ${memory.title || 'este recuerdo'}`} onClick={() => setGallery(photos)}>
                    <img loading="lazy" src={firstPhoto.src} alt={firstPhoto.alt} />
                    <span className="memory-image-chip">{photos.length > 1 ? <><Images size={17} /> {photos.length}</> : <ZoomIn size={19} />}</span>
                  </button>
                ) : <div className="memory-image memory-placeholder"><Camera size={31} strokeWidth={1.2} aria-hidden="true" /></div>}
                <div className="memory-copy">
                  {date && <time dateTime={memory.date}>{date}</time>}
                  <h3>{memory.title || 'Un recuerdo'}</h3>
                  {memory.description && <p>{memory.description}</p>}
                </div>
              </article>
            })}
          </div>
        </section>
      )}

      <section id="carta" className="letter-section page-width" aria-labelledby="letter-title">
        <div className="letter-shell">
          <div className="section-kicker"><span /> <Mail size={16} /> La carta <span /></div>
          <h2 id="letter-title">Unas palabras <em>para ti</em></h2>
          {letterOpen ? (
            <div className="letter-content">
              {gift.letter && <p>{gift.letter}</p>}
              {letterPhoto && <button type="button" className="letter-photo" aria-label="Ver foto de la carta" onClick={() => setGallery([letterPhoto])}><img loading="lazy" src={letterPhoto.src} alt={letterPhoto.alt} /></button>}
              <Heart size={20} aria-hidden="true" />
            </div>
          ) : (
            <>
              <div className="envelope" aria-hidden="true"><div className="envelope-flap" /><div className="envelope-seal"><Heart size={17} fill="currentColor" /></div></div>
              <button className="button button-primary" type="button" onClick={() => { setLetterOpen(true); celebrate() }}>Abrir la carta <Mail size={16} aria-hidden="true" /></button>
            </>
          )}
        </div>
        {onEdit && <button className="button button-ghost back-editor" type="button" onClick={onEdit}><Pencil size={17} /> Volver al editor</button>}
      </section>
      {!!burst && <div key={burst} className="particles" aria-hidden="true">{particles.map((style, index) => <Heart key={index} style={style} fill="currentColor" strokeWidth={1} />)}</div>}
      {gallery && <Lightbox photos={gallery} initialIndex={0} onClose={() => setGallery(null)} />}
    </main>
  )
}
