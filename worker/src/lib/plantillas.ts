// Correos en español (docs/implementacion/plantillas-correo.md).
// Los correos no cargan Fredoka ni las variables CSS: los colores van escritos, copiados de tokens.css.
export type Correo = { to: string; subject: string; html: string; text: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const layout = (inner: string) => `
<div style="background:#EAF2FC;padding:32px 16px;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#1E3A6E">
  <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border-radius:28px;padding:32px">${inner}</div>
</div>`;

const boton = (url: string, texto: string) => `
<p style="margin:28px 0"><a href="${esc(url)}" style="display:inline-block;background:#F6A934;color:#1E3A6E;text-decoration:none;font-weight:700;font-size:17px;padding:16px 28px;border-radius:999px">${texto}</a></p>`;

export function verificar(email: string, url: string): Correo {
  return {
    to: email,
    subject: "Activa tu cuenta de SilkLink",
    text: `Hola, ya casi.\n\nAbre este enlace para activar tu cuenta en SilkLink:\n${url}\n\nSi no creaste una cuenta, ignora este correo.`,
    html: layout(`
    <h1 style="margin:0 0 12px;font-size:26px">Hola, ya casi</h1>
    <p style="font-size:16px;line-height:1.5;color:#33497A">Toca el botón para activar tu cuenta en SilkLink.</p>
    ${boton(url, "Activar mi cuenta")}
    <p style="font-size:14px;color:#4A5F86">Si no creaste una cuenta, ignora este correo.</p>`),
  };
}

export function recuperar(email: string, url: string): Correo {
  return {
    to: email,
    subject: "Cambia tu contraseña de SilkLink",
    text: `¿Olvidaste tu contraseña?\n\nAbre este enlace para elegir una nueva. Vence en 1 hora:\n${url}\n\nSi no lo pediste tú, ignora este correo: tu contraseña no cambia.`,
    html: layout(`
    <h1 style="margin:0 0 12px;font-size:26px">¿Olvidaste tu contraseña?</h1>
    <p style="font-size:16px;line-height:1.5;color:#33497A">Toca el botón para elegir una nueva. El enlace vence en 1 hora.</p>
    ${boton(url, "Elegir contraseña nueva")}
    <p style="font-size:14px;color:#4A5F86">Si no lo pediste tú, ignora este correo: tu contraseña no cambia.</p>`),
  };
}
