import type { Gift } from './model'

const photo = (id: string, alt: string) => ({ id, alt, src: `${import.meta.env.BASE_URL}demo/${id}.jpg` })

export const demoGift: Gift = {
  id: 'ejemplo',
  title: 'Nuestra historia',
  recipient: '',
  dedication: 'Hay fotos que me regresan justo a ese momento. Hoy quería regalarte algunas, y contarte por qué todavía me hacen sonreír.',
  coverPhotoId: 'portada',
  letterPhotoId: null,
  photos: [
    photo('portada', 'Una pareja sonríe en una ladera al atardecer'),
    photo('cafe', 'Dos tazas de café sobre una mesa de madera'),
    photo('viaje', 'Una pareja contempla las montañas durante un viaje'),
    photo('cena', 'Una pareja comparte una cena a la luz de las velas'),
  ],
  memories: [
    { id: 'primero', title: 'Un café que se hizo tarde', date: '', description: 'Me acuerdo de que el café se enfrió. Había tanto de qué hablar que a los dos se nos olvidó tomarlo.', photoIds: ['cafe'] },
    { id: 'segundo', title: 'El camino que improvisamos', date: '', description: 'Nos pasamos la salida y terminamos viendo este paisaje. Todavía me alegra que ninguno estuviera poniendo atención.', photoIds: ['viaje'] },
    { id: 'tercero', title: 'Una noche en casa', date: '', description: 'Pusimos la receta al revés, cenamos tarde y me reí tanto que todavía me acuerdo de ese martes.', photoIds: ['cena'] },
  ],
  letter: 'Feliz cumpleaños, amor.\n\nHay días especiales que uno anota en el calendario. De los otros, me acuerdo porque estabas tú.\n\nGracias por todos esos ratitos que se volvieron grandes. Qué suerte poder seguir juntando recuerdos contigo.',
}
