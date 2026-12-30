# Documentación de SilkLink

Si es tu primera visita, lee solo [Cómo funciona](como-funciona.md). El resto es material de consulta.

| Quiero saber… | Documento |
|---|---|
| Cómo funciona todo, en resumen | [como-funciona.md](como-funciona.md) |
| Qué reglas cumple cada función | [`specs/`](../specs/README.md) |
| Qué tablas hay y quién puede leerlas | [Modelo de datos](../specs/00-modelo-de-datos.md) |
| Por qué se eligió cada cosa | [Registro de decisiones](decisiones.md) |
| Por qué Cloudflare y cómo se reparte el trabajo | [plan-cloudflare.md](plan-cloudflare.md) |
| Cómo se ve cada pantalla y con qué colores | [`diseno/`](diseno/README.md) |
| En qué orden se construyó | [`implementacion/`](implementacion/README.md) |
| Cómo se revisó la privacidad de las notas | [privacidad-fase-3.md](revisiones/privacidad-fase-3.md) |
| Qué se revisó antes de dar por lista la app | [revision-mvp.md](revision-mvp.md) |
| Qué quedó fuera y por qué | [mejoras.md](mejoras.md) |

## Códigos que verás en el código y en los documentos

| Código | Significa | Dónde se define |
|---|---|---|
| `R-CG-nn` | Regla de cuentas y grupos | [spec 01](../specs/01-cuentas-y-grupos.md) |
| `R-MR-nn` | Regla del mapa de recuerdos | [spec 02](../specs/02-mapa-de-recuerdos.md) |
| `R-CA-nn` | Regla del catálogo | [spec 03](../specs/03-catalogo.md) |
| `R-PN-nn` | Regla de planes y notificaciones | [spec 04](../specs/04-planes-y-notificaciones.md) |
| `R-PL-nn` | Regla de la plataforma | [spec 05](../specs/05-plataforma.md) |
| `AC-…-nn` | Criterio de aceptación: cómo se comprueba | En el mismo spec |
| `DB-Tnn` | Prueba obligatoria de la base | [spec 00](../specs/00-modelo-de-datos.md) |
| `D-nn` | Decisión de producto | [decisiones.md](decisiones.md) |
| `T-nn` | Decisión técnica | [decisiones.md](decisiones.md) |

Estos documentos describen el proyecto completo, incluidos los entornos en la nube que esta versión no trae.
