# Guías de implementación

Cómo construir SilkLink paso a paso sobre Cloudflare (plan gratis). Lee primero `AGENTS.md` (raíz del repo) y `../plan-cloudflare.md` (arquitectura y razones).

## Orden

| Paso | Archivo | Quién | Resultado |
|---|---|---|---|
| 0 | `00-preparacion.md` | Persona (dueño) | Cuentas de Cloudflare y APIs creadas, secretos cargados y `.dev.vars` completo |
| 1 | `fase-0-base.md` | Agente | Prueba de límites del plan gratis, repo (Vite + Worker), sistema visual, esquema base con guardas, auth, tick, PWA mínima, CI |
| 2 | `fase-1-cuentas-y-grupos.md` | Agente | Registro, grupos, invitaciones, cascarón de la app, `GroupRoom`, desactivar cuenta |
| 3 | `fase-2-mapa.md` | Agente | Mapa de recuerdos con fotos, tiempo real, papelera y alta manual del catálogo |
| 4 | `fase-3-catalogo.md` | Agente | TMDB/IGDB, biblioteca privada, estados, estrellas y notas del grupo |
| 5 | `fase-4-planes-y-push.md` | Agente | Planes, recordatorios push, convertir plan en recuerdo |
| 6 | `fase-5-pulido.md` | Agente | Actividad, filtros, estados globales, accesibilidad, rendimiento, revisión final |

Cada fase termina con su lista "Listo cuando" y una demo. No se empieza una fase con la anterior a medias.

## Material de apoyo (se consulta en todas las fases)

| Archivo | Para qué |
|---|---|
| `patrones.md` | Código de referencia: Worker y SPA, errores, migraciones y triggers de D1, Better Auth, guardas y servicios atómicos, pruebas de acceso, `GroupRoom`, fechas, notas, R2, APIs, mapa, push y tick, PWA. **Copiar y adaptar, no reinventar.** |
| `errores-comunes.md` | Trampas conocidas del stack. Leer antes de cada fase. |
| `plantillas-correo.md` | Correos de Better Auth en español y cómo se manejan los enlaces. |
| `../diseno/` | Sistema visual, tokens, pantallas (textos exactos y estados) y mockups HTML. |
| `../decisiones.md` | Registro de decisiones; agregar ahí todo lo que no esté en el spec. |

## Cómo leer una tarea

- Las casillas `- [ ]` se marcan en el mismo PR que las completa.
- `R-XX-NN` y `AC-XX-NN` son reglas y criterios de `specs/`; `DB-TNN` son pruebas de acceso (spec 00 §9).
- "**Verificar**" significa comprobar a mano (o contra la documentación vigente) antes de seguir. Muchos quedan resueltos en la prueba de límites de la Fase 0 (tarea 0.0).
- Los nombres de migraciones son orientativos en el número pero obligatorios en el orden (ver `../decisiones.md` T-14).
