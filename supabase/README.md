# Configurar Supabase

1. Crea un proyecto en el plan Free. Puedes entrar al panel de Supabase con GitHub.
2. En **SQL Editor**, ejecuta [`schema.sql`](schema.sql). Crea el almacenamiento privado y las funciones que validan la publicación y la lectura con código.
3. En **Authentication → Sign In / Providers**, habilita **Allow new users to sign up** y **Allow anonymous sign-ins**. El inicio anónimo permite abrir el regalo con un código sin registrar un correo. El permiso de edición se concede por separado en el paso siguiente.
4. En **Authentication → Users**, crea una cuenta con correo y contraseña para el editor y márcala como confirmada. Copia su UID de usuario y ejecuta en el editor SQL la consulta siguiente con ese UID.

   ```sql
   insert into nh_private.editors (user_id)
   values ('UID-DE-LA-CUENTA-DEL-EDITOR')
   on conflict do nothing;
   ```

5. En el entorno de Vite, configura `VITE_SUPABASE_URL` con la **Project URL** y `VITE_SUPABASE_PUBLISHABLE_KEY` con la **Publishable key** (`sb_publishable_…`). El código del navegador usa esa clave pública. Guarda las credenciales del editor en tu gestor de contraseñas.
6. Inicia sesión en la app con el correo y la contraseña de la cuenta del paso 4. Publica un regalo de prueba y abre el enlace en otro navegador para comprobar el acceso con código.

Si restauras un regalo en un proyecto distinto, importa el respaldo al editor, configura la URL y la clave pública del nuevo proyecto y vuelve a publicar. Para que el enlace anterior siga funcionando, conserva el dominio de la app y el identificador original del regalo.
