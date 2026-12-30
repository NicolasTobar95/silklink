# 00 · Preparación de cuentas y servicios

> Esto lo hace **una persona** (el dueño del proyecto), no el agente: requiere crear cuentas, pagar el dominio y copiar claves. El agente puede guiar, pero no debe inventar valores. Al terminar, `.dev.vars` queda completo y el agente puede empezar la Fase 0.

## Herramientas locales
- Node.js 22 LTS o superior, `pnpm` (vía `corepack enable`).
- Git y una cuenta de GitHub.
- No hace falta Docker: D1, R2 y los Durable Objects corren en local con Miniflare (dentro de `wrangler` y `@cloudflare/vite-plugin`).

## Servicios

| # | Servicio | Qué crear | Variables / resultado |
|---|---|---|---|
| 1 | **GitHub** | Repo privado `silklink`. Subir este contenido inicial (specs, docs, AGENTS.md). | — |
| 2 | **Cloudflare** | Cuenta (plan gratis). Instalar Wrangler y `wrangler login`. Copiar el *Account ID*. | `R2_ACCOUNT_ID` |
| 3 | **Dominio** | Comprarlo en Cloudflare Registrar o pasar sus DNS a Cloudflare (Email Service y Custom Domains lo exigen). | `APP_URL` de staging (`https://staging.TU-DOMINIO`) y producción |
| 4 | **D1** | `wrangler d1 create silklink-staging` y `wrangler d1 create silklink-prod`. Copiar los `database_id` a `wrangler.jsonc`. En local no se crea nada. | `database_id` por entorno |
| 5 | **R2** | Activar R2 → buckets `silklink-dev`, `silklink-staging` y `silklink-prod` (privados) → *Manage API Tokens* → token con lectura y escritura de objetos para esos buckets. Configurar CORS (patrones §10.3). | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` |
| 6 | **Email Service** | En el panel: *Email* → *Email Sending* → agregar el dominio y crear los registros SPF, DKIM y DMARC que pide. Elegir el remitente (ej. `hola@TU-DOMINIO`). **Comprobar que está disponible en el plan gratis y sus límites**; si no, crear cuenta en Resend y anotarlo en `docs/decisiones.md` (D-15). | `EMAIL_FROM` (y `RESEND_API_KEY` si se usa el respaldo) |
| 7 | **TMDB** | Cuenta en themoviedb.org → *Settings → API* → solicitar clave (uso personal) → copiar "API Read Access Token". | `TMDB_API_TOKEN` |
| 8 | **Twitch / IGDB** | Cuenta de Twitch con 2FA → *dev.twitch.tv/console* → registrar app (OAuth redirect `http://localhost`) → Client ID y Client Secret. | `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` |
| 9 | **Claves VAPID** | `pnpm dlx web-push generate-vapid-keys` (solo para generarlas; la librería no se usa en el Worker). Guardar ambas. | `VAPID_PUBLIC_KEY` (y `VITE_VAPID_PUBLIC_KEY` con el mismo valor), `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:tu@correo`) |
| 10 | **Secretos de la app** | `openssl rand -hex 32` dos veces. | `BETTER_AUTH_SECRET`, `TICK_SECRET` |
| 11 | **Cargar secretos remotos** | Para cada entorno: `wrangler secret put NOMBRE --env staging` (y `--env production`) con todos los secretos de spec 05 §11. | — |
| 12 | **GitHub Actions** | Token de API de Cloudflare con permisos de Workers, D1 y R2. Guardarlo en los secretos del repo. | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` (secretos de GitHub) |

## `.dev.vars` (local)

Copiar `.dev.vars.example` a `.dev.vars` y completar. `ALLOWED_EMAILS=*@silklink.test` permite registrar cuentas de prueba en local (R-CG-03); la app no envía correos (D-19). `VITE_VAPID_PUBLIC_KEY` va en `.env.local` (lo lee Vite, es público).

## Entornos

| Entorno | D1 | R2 | URL |
|---|---|---|---|
| Local | Miniflare (`.wrangler/state`) | bucket real `silklink-dev` (las URLs firmadas suben ahí) | `http://localhost:5173` |
| Staging | `silklink-staging` | `silklink-staging` | `https://staging.TU-DOMINIO` |
| Producción | `silklink-prod` | `silklink-prod` | `https://TU-DOMINIO` |

Nunca apuntes local ni staging a la base o al bucket de producción.

En local, las URLs firmadas suben directo al bucket real `silklink-dev` (por eso se necesita su token). Para que `BUCKET.head` mire ese mismo bucket y no uno simulado, el binding `BUCKET` del entorno de desarrollo se declara con `"remote": true` (remote bindings de Wrangler). **Verificar** que funciona con `@cloudflare/vite-plugin`; si no, en desarrollo comprobar la subida con un `HEAD` firmado con `aws4fetch`. En las pruebas de Vitest el bucket es siempre el simulado de Miniflare. Registrar la elección.
