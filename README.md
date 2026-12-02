# Nuestra historia

Álbum de cumpleaños para iPhone. Desde **Preparar regalo** puedes adjuntar fotos, reutilizarlas en distintos recuerdos, escribir una carta y ver cómo quedará el regalo. El borrador se guarda automáticamente.

En **Página de inicio**, elige **Mostrar mi regalo en el inicio** para guardar la versión que se abrirá en ese navegador. Después puedes elegir **Actualizar el inicio** con tus últimos cambios o **Volver al ejemplo** y conservar tu borrador.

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
3. En Cloudflare Pages Free, conecta el repositorio privado de GitHub. Elige `main` como rama de producción, `npm run build` como comando de compilación y `dist` como directorio de salida. Configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en el entorno de producción antes de compilar. Para carga directa, genera `dist` con las variables configuradas antes de subirlo.
4. Si ya preparaste el regalo en la versión local, usa **Exportar regalo** ahí y **Importar regalo** en el editor de la dirección HTTPS. Cada dirección tiene su propio borrador en el navegador.
5. En la app publicada, usa **Compartir regalo** para crear la invitación. Prueba el enlace y el código en un segundo navegador antes de entregarlos.

Tu pareja puede abrir el enlace en Safari y elegir **Compartir → Agregar a Inicio → Abrir como app web**. La invitación necesita internet para recuperar el regalo de Supabase.

Si Supabase se pausa por inactividad, puedes reanudar el mismo proyecto en el panel. Para migrar, importa el respaldo en el editor, apunta la app al nuevo proyecto y publica con el mismo código. Conserva la dirección de producción para mantener el enlace existente.
