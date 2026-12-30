# Diseño de SilkLink

> Dirección elegida: **B · Pastel redondito** (D-12). Este diseño es tan obligatorio como el spec: si una pantalla implementada no se parece a su mockup, está mal.

## Qué hay en esta carpeta

| Archivo | Para qué sirve |
|---|---|
| [`sistema-visual.md`](sistema-visual.md) | Reglas, colores, tipografía, medidas y **especificación de cada componente** con sus estados. Leer antes de escribir cualquier UI. |
| [`pantallas.md`](pantallas.md) | Cada ruta de la app: qué mockup la representa, estructura en móvil y escritorio, estados (carga, vacío, error), interacciones y textos exactos. |
| [`tokens.css`](tokens.css) | Variables de Tailwind v4 (`@theme`). Se copia tal cual a `app/globals.css`. |
| [`assets/`](assets/) | SVG finales: logo, mascota Seda en 5 poses, ícono del mapa, sticker de sol, estrellas. Se copian a `public/` o se convierten en componentes. |
| [`mockups/`](mockups/) | Código fuente de las 34 pantallas del lienzo (ver abajo cómo leerlo). |

## Cómo leer los mockups

Los archivos de `mockups/*.html` son la fuente exacta del lienzo de diseño. **No se ejecutan solos** (dependen del editor del lienzo), pero sirven como referencia milimétrica:

- Todo el estilo está en atributos `style="..."` en línea: de ahí salen tamaños, márgenes, radios, pesos de letra y colores exactos.
- `{{algo}}` es un dato que se rellena desde la función `renderVals()` al final de cada archivo. Ahí están los datos de ejemplo (títulos, notas, fechas).
- `<sc-for list="{{x}}" as="y">` es un bucle y `<sc-if value="{{x}}">` un condicional.
- Los bloques de color (`<div style="background: #...">`) donde iría una foto o un póster son **marcadores**: en la app real van imágenes.
- Los nombres y datos (Noa, Vera, Martina, las notas) son de ejemplo.

Al implementar una pantalla: abre su mockup, traduce la estructura a componentes del sistema (no copies el HTML con estilos en línea) y compara tamaños con lo que dice `sistema-visual.md`. Si el mockup y `sistema-visual.md` difieren en un valor, **gana `sistema-visual.md`** (los mockups tienen pequeñas variaciones de ±2 px).

El lienzo interactivo vive en claude.ai (página "B · Pastel redondito"). Pídele el enlace al dueño del proyecto si necesitas verlo; los archivos de esta carpeta tienen toda la información necesaria.

## Mapa de mockups

| Mockup | Ruta | Spec |
|---|---|---|
| `EstiloB` | — (sistema visual) | — |
| `EntrarMovilB`, `EntrarEscritorioB` | `/entrar` | R-CG-01..06 |
| `RegistroMovilB` | `/registro` | R-CG-01..03, R-CG-18 |
| `VerificarMovilB` | ~~`/verificar`~~ eliminada (D-19); solo como patrón de A4 y A5 | — |
| `InicioMovilB`, `InicioEscritorioB` | `/inicio` | R-CG-09, R-CG-21 |
| `InvitacionMovilB` | `/invitar/[code]` | R-CG-16..20 |
| `MapaMovilB`, `MapaEscritorioB` | `/g/[id]/mapa` (y `?r=` en escritorio) | 02 completo |
| `ListaRecuerdosMovilB` | `/g/[id]/mapa?vista=lista` | R-PL-05, R-MR-25 |
| `RecuerdoMovilB` | `/g/[id]/mapa?r=[memoryId]` en móvil | R-MR-01..22 |
| `NuevoRecuerdoMovilB`, `NuevoRecuerdoEscritorioB` | diálogo "Nuevo recuerdo" / "Editar recuerdo" | R-MR-01..03, R-MR-13..19 |
| `CatalogoMovilB`, `CatalogoEscritorioB` | `/g/[id]/catalogo` | R-CA-15..25 |
| `FichaMovilB` | `/item/[catalogItemId]` | R-CA-11..14, R-CA-19..22 |
| `AgregarMovilB`, `AgregarEscritorioB` | diálogo "Agregar" | R-CA-01..10 |
| `AgregarManualMovilB` | diálogo "Agregar a mano" | R-CA-08 |
| `BibliotecaMovilB`, `BibliotecaEscritorioB` | `/biblioteca` | R-CA-11..14 |
| `PlanesMovilB`, `PlanesEscritorioB` | `/g/[id]/planes` | 04 completo |
| `NuevoPlanMovilB` | diálogo "Nuevo plan" / "Editar plan" | R-PN-01..04 |
| `MasMovilB` | `/g/[id]/mas` (solo móvil) | R-PL-02 |
| `AjustesGrupoMovilB`, `AjustesGrupoEscritorioB` | `/g/[id]/ajustes` | R-CG-11..15, R-CG-22..25 |
| `AjustesCuentaMovilB`, `AjustesCuentaEscritorioB` | `/ajustes` (+ diálogo desactivar) | R-CG-07, R-CG-26..28, R-PN-18..20 |
| `InstalarMovilB` | `/instalar` | R-PN-20, R-PL-08 |
| `PapeleraMovilB`, `PapeleraEscritorioB` | `/g/[id]/papelera` | R-MR-26 |
| `ActividadMovilB`, `PapeleraEscritorioB` (columna derecha) | `/g/[id]/actividad` | R-PL-22 |

Las pantallas que no tienen mockup propio están descritas en `pantallas.md` con la indicación de qué patrón reutilizar.
