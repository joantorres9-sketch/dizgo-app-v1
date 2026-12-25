# app.dizgo.app en el VPS

La app entra como un contenedor mas detras del Caddy que ya sirve `www`, `bot` y `n8n`.
No instalar Coolify ni otro proxy: los puertos 80 y 443 ya estan ocupados.

## Pasos para staging.dizgo.app

1. **GitHub** -> Settings -> Secrets and variables -> Actions -> pestana **Variables**:
   crear `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
2. **GitHub** -> Actions -> "Construir imagen para el VPS" -> Run workflow.
3. **Namecheap** -> DNS de dizgo.app: registro `A`, host `staging`, valor `104.207.87.94`.
4. **Servidor**, carpeta `/opt/dizgo-app/`: copiar `docker-compose.yml` y crear `.env`
   a partir de `env.ejemplo`. Permisos: `chmod 600 .env`.
5. **Servidor**: la imagen es privada, asi que hace falta `docker login ghcr.io` con un token
   de GitHub que solo tenga `read:packages`. Luego `docker compose up -d`.
6. **Servidor**: agregar el bloque al Caddy, comprobarlo y recargar:

       cp /opt/n8n/Caddyfile /opt/n8n/Caddyfile.antes-de-app
       cat Caddyfile.staging >> /opt/n8n/Caddyfile
       docker exec n8n-caddy-1 caddy validate --config /etc/caddyfile --adapter caddyfile
       docker exec n8n-caddy-1 caddy reload --config /etc/caddyfile --adapter caddyfile

   Si `validate` falla, no recargar: restaurar la copia con `cat Caddyfile.antes-de-app > Caddyfile`.
7. **Supabase** -> Authentication -> URL Configuration: agregar `https://staging.dizgo.app/**`.

## Cuidado al probar

- `staging` usa la **misma base de datos real** que produccion.
- Los avisos de Stripe, Wompi y WhatsApp siguen llegando a `app.dizgo.app` (Vercel) hasta
  cambiar el DNS.
- El enlace del correo de recuperar contrasena apunta a `app.dizgo.app`.

## Actualizar la app despues

Ejecutar el workflow y luego, en `/opt/dizgo-app/`:

    docker compose pull && docker compose up -d
