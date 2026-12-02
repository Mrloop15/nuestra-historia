# Nuestra historia

Álbum de cumpleaños para iPhone. Desde **Preparar regalo** puedes adjuntar fotos, reutilizarlas en distintos recuerdos, escribir una carta y ver cómo quedará el regalo. El borrador se guarda en el navegador que usaste para editarlo.

## Probar en esta computadora

Usa Node.js 22.12 o posterior.

```sh
npm install
npm run dev
```

Abre la dirección que imprime Vite. Para empezar desde un respaldo, usa **Preparar regalo → Importar regalo**. Conserva el ZIP en un lugar privado, ya que contiene las fotos y los textos del álbum.

## Activar el enlace privado

1. Crea o abre un proyecto Supabase **Free** y sigue [la configuración de Supabase](supabase/README.md).
2. Para verificarlo localmente, copia `.env.example` a `.env.local` y completa los valores de la URL y la clave publicable. Reinicia Vite si ya estaba abierto.
3. En Cloudflare Pages Free, configura las mismas variables para el entorno de producción. Con un repositorio GitHub conectado, usa `npm run build` como comando de compilación y `dist` como directorio de salida. Para carga directa, genera `dist` con las variables configuradas antes de subirlo.
4. Abre la dirección HTTPS de producción. Prepara el regalo, guárdalo con **Exportar regalo** y usa **Compartir regalo** para crear la invitación. Prueba el enlace y el código en un segundo navegador antes de entregarlos.

Tu pareja puede abrir el enlace en Safari y elegir **Compartir → Agregar a Inicio → Abrir como app web**. La invitación necesita internet para recuperar el regalo de Supabase.

Si Supabase se pausa por inactividad, puedes reanudar el mismo proyecto en el panel. Para migrar, importa el respaldo en el editor, apunta la app al nuevo proyecto y publica con el mismo código. Conserva la dirección de producción para mantener el enlace existente.
