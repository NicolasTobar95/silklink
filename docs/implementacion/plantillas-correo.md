# Plantillas de correo (Better Auth + Email Service)

> **En pausa (D-19).** La app no envía correos mientras no haya dominio propio: el registro usa una lista cerrada y los enlaces de restablecer los genera el administrador. Este archivo y `worker/src/lib/plantillas.ts` quedan para cuando se active (`docs/mejoras.md`).

Los correos los arma el Worker en `worker/src/lib/plantillas/` y los envía `sendEmail` (patrones §4.4). Better Auth entrega la `url` ya firmada de cada enlace: la plantilla solo la inserta.

| Correo | Disparador en Better Auth | URL que entrega | A dónde termina |
|---|---|---|---|
| Activar cuenta | `emailVerification.sendVerificationEmail` | `{APP_URL}/api/auth/verify-email?token=…&callbackURL=…` | `callbackURL` (`/inicio` o `/invitar/{code}`, R-CG-18), con sesión iniciada |
| Recuperar contraseña | `emailAndPassword.sendResetPassword` | `{APP_URL}/api/auth/reset-password/{token}?callbackURL=/restablecer` | `/restablecer?token=…` |

Estilo: fondo `#EAF2FC`, tarjeta blanca con radio 28, título en navy `#1E3A6E`, botón mostaza `#F6A934` con texto navy, fuente del sistema (los correos no cargan Fredoka de forma confiable). Cada correo tiene versión HTML y texto plano.

Remitente: `EMAIL_FROM` (ej. `SilkLink <hola@TU-DOMINIO>`). El dominio debe estar verificado en Cloudflare Email Service (SPF, DKIM y DMARC).

## Activar cuenta
**Asunto:** Activa tu cuenta de SilkLink

```ts
export const verificar = (user: { email: string }, url: string) => ({
  to: user.email,
  subject: "Activa tu cuenta de SilkLink",
  text: `Hola, ya casi.\n\nAbre este enlace para activar tu cuenta en SilkLink:\n${url}\n\nSi no creaste una cuenta, ignora este correo.`,
  html: layout(`
    <h1 style="margin:0 0 12px;font-size:26px">Hola, ya casi</h1>
    <p style="font-size:16px;line-height:1.5;color:#33497A">Toca el botón para activar tu cuenta en SilkLink.</p>
    ${boton(url, "Activar mi cuenta")}
    <p style="font-size:14px;color:#4A5F86">Si no creaste una cuenta, ignora este correo.</p>`),
});
```

## Recuperar contraseña
**Asunto:** Cambia tu contraseña de SilkLink

```ts
export const recuperar = (user: { email: string }, url: string) => ({
  to: user.email,
  subject: "Cambia tu contraseña de SilkLink",
  text: `¿Olvidaste tu contraseña?\n\nAbre este enlace para elegir una nueva. Vence en 1 hora:\n${url}\n\nSi no lo pediste tú, ignora este correo: tu contraseña no cambia.`,
  html: layout(`
    <h1 style="margin:0 0 12px;font-size:26px">¿Olvidaste tu contraseña?</h1>
    <p style="font-size:16px;line-height:1.5;color:#33497A">Toca el botón para elegir una nueva. El enlace vence en 1 hora.</p>
    ${boton(url, "Elegir contraseña nueva")}
    <p style="font-size:14px;color:#4A5F86">Si no lo pediste tú, ignora este correo: tu contraseña no cambia.</p>`),
});
```

Configurar `resetPasswordTokenExpiresIn: 3600` en Better Auth para que coincida con el texto.

## Piezas comunes

```ts
// La url viene de Better Auth; escaparla igual por si acaso.
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

const layout = (inner: string) => `
<div style="background:#EAF2FC;padding:32px 16px;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#1E3A6E">
  <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border-radius:28px;padding:32px">${inner}</div>
</div>`;

const boton = (url: string, texto: string) => `
<p style="margin:28px 0"><a href="${esc(url)}" style="display:inline-block;background:#F6A934;color:#1E3A6E;text-decoration:none;font-weight:700;font-size:17px;padding:16px 28px;border-radius:999px">${texto}</a></p>`;
```

## Enlaces inválidos o vencidos

- Verificación con token inválido: Better Auth redirige a `callbackURL?error=…`. La SPA, al ver `error` en `/inicio`, `/invitar/…` o `/entrar`, manda a `/entrar?error=enlace`.
- Recuperación con token inválido: redirige a `/restablecer?error=INVALID_TOKEN` → la pantalla muestra el mismo banner.
- En `/entrar`, si viene `?error=enlace`, mostrar el banner de error "Ese enlace ya no sirve. Pide uno nuevo."

**Verificar** en la documentación vigente de Better Auth los nombres exactos de los parámetros de error y de `callbackURL`.

## Invitación sin cuenta (R-CG-18)

`signUp.email({ …, callbackURL: "/invitar/ABCD2345" })`: Better Auth pone ese `callbackURL` en el enlace de verificación y, al verificar, la persona llega con sesión iniciada a la invitación, que la acepta. Como respaldo (por ejemplo, si abre el correo en otro navegador), guardar también el código en una cookie corta `invite_code` (1 hora) antes del registro; `/inicio` la lee y redirige a `/invitar/{code}`.
