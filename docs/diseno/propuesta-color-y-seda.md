# Propuesta: más color y más Seda (2026-11-04)

Revisión de las capturas de las fases 4 y 5 (1440 y 390 px). Estas pantallas se ven planas: mucho blanco y azul claro, sin ilustración. La propuesta respeta sistema-visual §8: máximo una Seda por pantalla, entre 56 y 200 px, decorativa (`aria-hidden`) y sin tapar contenido; las escenas van en tarjeta redondeada. Los colores salen solo de `tokens.css`.

**Estado:** integrada (T-85). Diferencias con esta propuesta en `docs/decisiones.md`.

## Pantallas a mejorar

| # | Pantalla | Qué falta | Propuesta | Imagen |
|---|---|---|---|---|
| 1 | Actividad (F6) | Lista blanca sin ningún acento; todas las filas iguales | Ícono de color por tipo de acción (recuerdo `lilac`, hilo `pink`, catálogo `cream`, plan `mint`, integrante `sky`); los días ("Hoy", "Ayer") como píldoras; Seda arriba a la derecha del título | **bitacora** (nueva) |
| 2 | Planes vacío | Usa `durmiendo`, que ya sale en catálogo y papelera | Escena reservada en sistema-visual §8.1: picnic con calendario | **picnic** (nueva, escena) |
| 3 | Plan nuevo / editar | Formulario sin nada de color; abajo queda espacio vacío en móvil | Seda pequeña junto al título "Nuevo plan" (escritorio, panel) o abajo del formulario (móvil); chips de "Recordarles" activos en `mustard` claro en vez de `pink` | **mochila** (nueva) |
| 4 | Mi cuenta → Notificaciones | Tres tarjetas blancas iguales | Tarjeta "Notificaciones" con fondo `cream` y la campana reservada en §8.1; mostrarla más grande cuando las notificaciones están apagadas o bloqueadas | **campana** (nueva) |
| 5 | Más (móvil) | La mitad de abajo queda vacía | Escena sin uso `estrellas` (ya existe) o una nueva con Seda en una hamaca de hilo, al pie, en tarjeta redondeada | **hamaca** (nueva, opcional) |
| 6 | Mapa en lista y filtros sin resultados | Solo texto: "Ningún recuerdo cumple estos filtros." | Usar la pose `lupa`, que ya existe, con un botón "Limpiar filtros"; en el lienzo, el mismo aviso flotante si ningún recuerdo cumple | — (ya existe) |
| 7 | Recuerdo sin foto (lista y polaroid) | Cuadrado `lilac` con ícono gris | Mantener el `lilac` y cambiar el ícono por un ovillo pequeño con hilo, en un tono más vivo y distinto según el id (lilac / pink / cream / mint, con `nodeRotation`-style hash) | **ovillo-mini** (nueva, ícono) |
| 8 | Papelera con elementos | Bien; la columna de actividad repite el problema 1 | Se arregla con el punto 1 | — |
| 9 | Ajustes del grupo / Mi cuenta (cabecera) | Cabecera solo con título | Banda `pink` suave detrás del avatar y el nombre (como las cabeceras de detalle) | — |

Prioridad sugerida: 1, 2, 4, 3, 6, 7, 5.

## Prompts para generar las imágenes

### Estilo base (pegar antes de cada prompt)

> Cute kawaii chibi mascot illustration of "Seda", a small silkworm caterpillar character. Cream/ivory soft round body made of 4–5 plump segments, big round head, two thin antennae ending in glossy coral-pink balls, large shiny dark-brown eyes with white highlights, rosy pink blush cheeks, tiny open happy mouth, a small red satin bow tied at the neck, and a thin red thread that loosely curls around her. Clean soft brown outlines (not black), gentle cel shading, pastel palette, warm and cozy, children's picture book style. Same character design in every image.

### Formato

- **Poses** (bitacora, mochila, campana, hamaca, ovillo-mini): fondo **transparente** (PNG), cuadrado 1024×1024, personaje centrado con margen de ~8 % alrededor, sin texto, sin sombra en el suelo (o solo una sombra suave muy tenue).
- **Escenas** (picnic): 16:9, 1536×864, con fondo, sin texto ni letras en ningún lado.
- Colores de la app para acompañar: sky `#EAF2FC`, pink `#F9D9E3`, cream `#FDF1CF`, lilac `#E2D6F2`, mint `#D7F0E6`, mostaza `#F6A934`, azul `#2F6BB5`, navy `#1E3A6E`.

### 1. bitacora (Actividad) · pose

> [Estilo base] Seda is sitting and happily writing in a small open pastel-pink diary with a tiny pencil, the red thread from her bow trails across the page like a line of handwriting. A couple of tiny floating icons around her: a small polaroid photo, a little star and a small heart, in pastel lilac, cream and mint. Transparent background, square 1024×1024, no text.

### 2. picnic (Planes vacío) · escena 16:9

> [Estilo base] Wide cozy scene: Seda sitting on a pastel pink-and-cream checkered picnic blanket on soft green grass in a sunny park, next to a small wicker basket. Beside her stands a cute oversized desk calendar with one day circled with a red thread heart. Pastel sky blue background (#EAF2FC tones), a few soft clouds, small flowers in mint and lilac, a yarn ball rolling on the blanket. Warm afternoon light. 16:9, 1536×864, no text or numbers on the calendar.

### 3. mochila (Nuevo plan) · pose

> [Estilo base] Seda standing ready for an outing, wearing a tiny mustard-yellow (#F6A934) backpack, holding a small paper map in one hand, with an excited smile. The red thread from her bow forms a small heart in the air. Transparent background, square 1024×1024, no text.

### 4. campana (Notificaciones) · pose

> [Estilo base] Seda happily ringing a shiny golden bell (mustard/gold tones) held with both little arms, small motion lines and two tiny musical sparkles around the bell. The red thread is tied to the bell's handle. Transparent background, square 1024×1024, no text.

### 5. hamaca (Más, opcional) · pose

> [Estilo base] Seda relaxing in a little hammock woven from red and pink thread, hanging between two small yarn balls (lilac and mint) instead of trees, eyes closed with a peaceful smile, a tiny star floating above. Transparent background, wide composition centered in a square 1024×1024, no text.

### 6. ovillo-mini (recuerdo sin foto) · ícono

> Minimal cute icon of a small round yarn ball with a loose thread forming a tiny heart, kawaii style, soft brown outline, flat pastel colors, no face, no character. Transparent background, square 512×512, centered, simple enough to read at 32 px. Make 4 color variants: lilac #E2D6F2, pink #F9D9E3, cream #FDF1CF, mint #D7F0E6 (slightly darker shade for the shading).

## Cómo entregarlas

Guardar los originales (PNG) con estos nombres: `bitacora.png`, `picnic.png`, `mochila.png`, `campana.png`, `hamaca.png`, `ovillo-mini-lilac.png`, `ovillo-mini-pink.png`, `ovillo-mini-cream.png` y `ovillo-mini-mint.png`. Al integrarlas se convierten a WebP (480 px las poses, 720 px las escenas, como T-71/T-72) en `src/assets/seda/`.
