# Posibles mejoras

Ideas que quedaron fuera a propósito para mantener SilkLink gratis y simple (D-18). No son tareas: cada una se convierte en decisión (`docs/decisiones.md`) y en cambio de spec solo si el dueño la aprueba. Formato: qué es, qué la destraba y qué habría que tocar.

## Dominio propio y correos

**Qué:** un dominio propio (`silklink.algo`) con el Worker como Custom Domain y Cloudflare Email Sending activo.

**Qué la destraba:** comprar un dominio (alrededor de 10 USD al año en Cloudflare Registrar), así que hoy choca con D-18. Un dominio gratis (por ejemplo `eu.org`) también serviría si llegara a aprobarse.

**Qué permitiría:**
- Registro abierto con verificación de correo, en vez de la lista `ALLOWED_EMAILS` (vuelve la pantalla A3 y el mockup `VerificarMovilB`).
- Que cada persona recupere su contraseña sola desde `/recuperar`, sin pedirle un enlace al administrador.
- La Cache API para las búsquedas del catálogo (P-06).
- Una URL más corta y fácil de compartir que `*.workers.dev`.

**Qué tocar:** `worker/src/auth.ts` (volver a `requireEmailVerification`, `sendVerificationEmail` y `sendResetPassword`), `lib/email.ts` y `lib/plantillas.ts` (ya escritos), `docs/implementacion/plantillas-correo.md`, `wrangler.jsonc` (rutas y `EMAIL_FROM`), R-CG-03, R-CG-05, R-CG-06 y AC-CG-01 (estado anterior en el historial de git, antes de D-19), pantallas A1–A4 y la cookie de respaldo `invite_code`.

## Restablecer contraseña desde la app

**Qué:** que el administrador genere el enlace de restablecer desde `/admin/estado` en vez de usar la terminal.

**Qué la destraba:** nada; es gratis. Solo hace falta si usar el script resulta incómodo.

**Qué tocar:** una ruta protegida con `ADMIN_EMAILS` que llame a una función de `auth.ts`, y un botón en `/admin/estado` (R-PL-12).

## Dar acceso sin redesplegar ni usar la terminal

**Qué:** que una invitación válida a un grupo también sirva como permiso para registrarse, para no tener que agregar cada correo a `ALLOWED_EMAILS`.

**Qué la destraba:** nada; es gratis. Solo vale la pena si se suman amigos a grupos con frecuencia.

**Qué tocar:** R-CG-03 y el hook de registro en `auth.ts` (aceptar el registro si `next` trae un código válido con cupo). La lista seguiría existiendo para quienes llegan sin invitación.

## Cargar el mapa por partes

**Qué:** pedir y dibujar solo los recuerdos que se ven en pantalla (más un margen) y traer el resto al mover o hacer zoom, en vez de cargar todo el mapa de una vez (idea del dueño, 2026-11-04).

**Qué la destraba:** que el mapa crezca a más de 1.000–2.000 recuerdos. Hoy, con 300 recuerdos y 400 hilos, el mapa carga en 2,7–2,8 s con CPU 4× y 4G (R-MR-28), y las portadas ya quedan en la caché del service worker (T-89). Con dos personas no se espera llegar a ese tamaño pronto.

**Qué tocar:**
- `GET /api/groups/:id/map` con un rectángulo (`x1,y1,x2,y2`) y un índice por `(group_id, x, y)` en `memories`.
- Los hilos cuyo otro extremo queda fuera de pantalla, que igual hay que dibujar.
- La lista y los filtros (R-MR-25), que hoy recorren todo el mapa en el navegador.
- El tiempo real: un evento de un recuerdo fuera de pantalla no debería pedir nada.
- React Flow ya dibuja solo lo visible (`onlyRenderVisibleElements`), así que la mejora es en datos y red, no en el dibujo.
