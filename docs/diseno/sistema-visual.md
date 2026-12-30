# Sistema visual · B · Pastel redondito

Todo es **blando**: esquinas grandes, sin bordes, sombras suaves teñidas de azul y mucho aire. Letras redondas. Un gusanito de seda (Seda) acompaña en momentos vacíos o especiales.

Los valores exactos están en [`tokens.css`](tokens.css). En este documento, los nombres en `código` son tokens (`bg-pink`, `text-ink-soft`, `rounded-card`, `shadow-float`…).

---

## 1. Reglas que no se rompen

1. **Sin bordes en contenedores.** Tarjetas, paneles y barras se separan del fondo con color (`surface` sobre `sky`) y sombra suave. Los únicos bordes permitidos: el borde de foco (2 px `royal`) en inputs, el borde de error (2 px `coral-dark`), los bordes punteados de "agregar" (2,5 px `dash`) y el anillo de selección (3 px `royal`, como `box-shadow`).
2. **La acción principal es mostaza con texto navy.** Nunca texto blanco sobre mostaza (no se lee). Una sola acción principal por pantalla o diálogo.
3. **Coral solo para palabras grandes (≥ 24 px)**: la palabra destacada de un título, en DM Serif Display itálica. Una por título como máximo. Para texto chico rojo (errores, destructivo, etiquetas de hilo) se usa `coral-dark`.
4. **Ámbar (`mustard`) es de las estrellas y la acción principal.** No se usa para otra cosa salvo stickers decorativos.
5. **Nada de blanco puro sobre blanco ni negro.** El texto más oscuro es `navy`.
6. **Áreas táctiles de 44 px como mínimo.** Botones principales de 52–58 px.
7. **Contraste AA**: los pares de color de la sección 2 ya están verificados. No inventes pares nuevos sin medirlos.
8. **Íconos de trazo redondeado**, grosor 2,4 a 24 px. Nunca emoji en la interfaz.
9. **Español neutro y cercano**: tuteo, frases cortas, sin signos de exclamación en errores.

---

## 2. Color

| Token | Hex | Uso | Pares verificados |
|---|---|---|---|
| `sky` | #EAF2FC | Fondo de toda la app | navy 9,9 · navy-2 7,8 · ink-soft 5,7 · royal 4,8 |
| `surface` | #FFFFFF | Tarjetas, inputs sobre sky, barra inferior, paneles | ink-soft 6,4 · coral-dark 5,9 |
| `pink` | #F9D9E3 | Ítem activo de navegación, tabs activos, cabeceras de detalle, sección vacía, invitación | navy · navy-2 6,8 · ink-soft 4,9 · coral (≥ 24 px) 3,7 |
| `cream` | #FDF1CF | Chips de item del catálogo, chips de nota, ficha, avisos suaves | amber-dark 8,0 · ink-soft 5,7 |
| `lilac` | #E2D6F2 | Manchas decorativas, fondo de pose "durmiendo" | navy |
| `mint` | #D7F0E6 | Éxito, estado "Visto", aviso de papelera | success 6,4 |
| `blue-tint` | #DCEBFA | Estado "Pendiente", chips de lugar | navy 9,2 |
| `tint` | #EEF3FA | "Sin evaluar", relleno de estrella vacía, botones suaves dentro de tarjetas blancas | navy |
| `navy` | #1E3A6E | Texto principal, íconos, texto de botones mostaza | — |
| `navy-2` | #33497A | Párrafos secundarios | — |
| `ink-soft` | #4A5F86 | Metadatos, ayudas, íconos inactivos | — |
| `royal` | #2F6BB5 | Barra lateral, links, foco, hilos del mapa, botón "Unirme" (texto blanco 5,4) | — |
| `mustard` | #F6A934 | Botón principal, estrellas llenas, stickers | navy 5,6 |
| `mustard-line` | #C47A12 | Contorno de estrellas | — |
| `amber-text` | #8F5610 | Texto ámbar sobre sky o blanco | 5,3 |
| `amber-dark` | #6B3F05 | Texto sobre cream | 8,0 |
| `coral` | #C8443F | Palabra destacada (≥ 24 px), color de integrante | sky 4,3 (solo grande) |
| `coral-dark` | #B23A35 | Errores, acciones destructivas, etiquetas de hilo | blanco 5,9 · sky 5,2 |
| `success` | #1F5E48 | Texto sobre mint | — |
| `dash` | #8EA9C8 | Bordes punteados de "agregar" | — |

**Colores de integrantes** (`member-1` … `member-8`): se asignan por orden de ingreso al grupo (`joined_at`), el creador es `member-1`. Siempre con texto blanco. Si hay más de 8 integrantes, el ciclo se repite. El color se calcula en el cliente, no se guarda en la base.

**Manchas decorativas**: formas orgánicas grandes (`border-radius: 58% 42% 50% 50% / 48% 56% 44% 52%` y variantes) en `pink`, `cream` o `lilac`, puestas detrás del contenido con `position: absolute`, `aria-hidden` y `pointer-events: none`. Máximo 3 por pantalla y nunca detrás de texto largo.

---

## 3. Tipografía

Fuentes autoalojadas con Fontsource (variables `--font-fredoka`, `--font-nunito`, `--font-dm-serif`; ver `docs/implementacion/fase-0-base.md` 0.2):
- **Fredoka** 500/600: títulos, nombres de recuerdos, títulos de tarjetas, texto de botones principales, tabs.
- **Nunito** 400/600/700/800: todo lo demás. El peso base del cuerpo es **600**.
- **DM Serif Display itálica** 400: solo la palabra destacada.

| Estilo | Fuente | Tamaño / alto de línea | Peso | Dónde |
|---|---|---|---|---|
| `display` | Fredoka | 50–56 / 1.05 | 600 | Portada de escritorio (entrar, inicio) |
| `h1` | Fredoka | 30–32 (móvil 28–34) / 1.1 | 600 | Título de pantalla |
| `h2` | Fredoka | 20–22 / 1.2 | 600 | Título de sección |
| `h3` | Fredoka | 17–18 / 1.2 | 600 | Título de tarjeta, item, recuerdo en lista |
| `body` | Nunito | 16 / 1.55 | 600 | Párrafos, inputs |
| `label` | Nunito | 15 / 1.3 | 800 | Etiquetas de formulario |
| `meta` | Nunito | 13–14 / 1.35 | 700 | Fechas, conteos, ayudas |
| `chip` | Nunito | 13–15 | 800 | Chips, píldoras de estado |
| `badge` | Nunito | 11–12, mayúsculas, `letter-spacing: .08em` | 800 | Etiqueta de fecha ("FEB"), únicos textos de 12 px o menos |
| `accent` | DM Serif Display | igual al título que acompaña | 400 itálica | Palabra destacada en `coral` |

Ejemplos de títulos con palabra destacada: "Hola de *nuevo*", "Lo que queremos *ver*", "Lo que *viene*", "Viaje a *Pucón*", "Mi *biblioteca*", "¿Qué vivieron *hoy*?". En títulos de recuerdos, la palabra destacada es la última palabra del título del recuerdo **solo en la vista de detalle**; en listas y nodos el título va completo en Fredoka.

---

## 4. Espaciado, medidas y forma

- Escala de espaciado (px): 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 40.
- Margen lateral: móvil **14–16 px**; escritorio **24–32 px**.
- Separación entre tarjetas de una lista: 10–14 px. Dentro de una tarjeta: 6–10 px.

| Elemento | Alto | Radio |
|---|---|---|
| Botón principal | 56 (58 en pantallas de acceso) | píldora (`9999px`) |
| Botón secundario / suave | 46–56 | píldora |
| Botón pequeño dentro de tarjeta | 40–46 | píldora |
| Botón de ícono | 48–54, círculo | 50 % |
| Input, select | 54–56 | `rounded-input` (20) |
| Textarea | auto, padding 14 × 18 | 20 |
| Control segmentado | pista con padding 5, segmentos de 38–46 | pista 24–28, segmento píldora |
| Chip | 30–40 | mitad del alto |
| Tarjeta | auto, padding 10–22 | `rounded-card` (26–32) |
| Panel lateral / cabecera curva | — | `rounded-panel` (36); cabeceras curvas solo abajo: `0 0 40px 40px` |
| Diálogo | — | `rounded-dialog` (40) |
| Póster en tarjeta | proporción 2:3 | 16–22 |
| Foto en polaroid | — | 16–18 |
| Avatar | 20–76 | 50 %; borde blanco de 3 px cuando se superponen (solape −12 px) |

**Sombras:** `shadow-card` para tarjetas en listas; `shadow-float` para botones flotantes, selector de grupo y botones de ícono sobre fondos; `shadow-nav` para la barra inferior; `shadow-polaroid` para nodos y fotos inclinadas; `shadow-dialog` para diálogos; `shadow-primary` solo en el botón principal mostaza.

---

## 5. Íconos

Usar `lucide-react` con `strokeWidth={2.4}` y tamaño 20–24 (16–18 dentro de chips). Mapeo:

| Concepto | Ícono |
|---|---|
| Mapa | `assets/icono-mapa.svg` (propio, constelación de 3 puntos) |
| Catálogo | `Clapperboard` |
| Planes | `CalendarDays` |
| Más | `Ellipsis` |
| Actividad | `Clock3` |
| Mi biblioteca | `Bookmark` |
| Papelera | `Trash2` |
| Ajustes del grupo | `Users` |
| Buscar / filtrar | `Search` / `SlidersHorizontal` |
| Agregar | `Plus` (grosor 3 en botones principales) |
| Editar / cerrar / volver / más acciones | `Pencil` / `X` / `ChevronLeft` / `MoreHorizontal` |
| Lugar / item del catálogo | `MapPin` / `Film` (juego: `Gamepad2`) |
| Recordatorio | `Bell` |
| Fotos | `ImagePlus` |
| Privado | `Lock` |
| Instalar / compartir | `Download` / `Share` |
| Hecho | `Check` |
| Mostrar contraseña | `Eye` / `EyeOff` |

Íconos dentro de una "mancha": círculo de 30–46 px con fondo pastel (`blue-tint`, `cream`, `pink`, `lilac`, `mint`) e ícono navy.

---

## 6. Movimiento

- Duraciones: `duration-fast` (150 ms) para hover y presión; `duration-base` (250 ms) para paneles, diálogos y hojas.
- Curva: `ease-soft`.
- Botones: al presionar, `scale(0.97)`.
- Hojas inferiores (móvil): entran desde abajo; diálogos (escritorio): aparecen con `opacity` + `scale(0.98 → 1)`.
- Nodos del mapa: al soltar, un pequeño rebote (`scale 1.04 → 1` en 250 ms).
- Hilos del mapa (T-90): al abrir el mapa, cada hilo se "cose" de una foto a la otra en 700 ms, en un barrido de izquierda a derecha (el último empieza a los 500 ms). Solo en la primera carga, con un tope de 150 hilos a la vista; los que aparecen después (al mover el mapa o por el socket) se ven enteros. Es solo un adorno: los datos y las fotos ya están cargados.
- Celebración: al poner 5 estrellas, aparece Seda "celebrando" 1,2 s junto al control (una vez por item y sesión).
- Respetar `prefers-reduced-motion` (ya está en `tokens.css`).

---

## 7. Componentes

Cada componente vive en `components/ui/` (genéricos) o `features/<módulo>/components/` (específicos). Todos aceptan `className` para ajustes de posición, nunca para cambiar colores.

### 7.1 `Button`
- Variantes:
  - `primary`: fondo `mustard`, texto `navy`, Fredoka 600 17 px, `shadow-primary`, alto 56.
  - `secondary`: fondo `surface`, texto `navy`, `shadow-float` (sobre fondo `sky`) o fondo `sky` sin sombra (dentro de tarjetas blancas).
  - `royal`: fondo `royal`, texto blanco (solo "Unirme").
  - `danger`: fondo `coral-dark`, texto blanco (solo confirmación final de acciones destructivas).
  - `danger-soft`: fondo `sky`/`tint`, texto `coral-dark` ("Salir del grupo", "Revocar", "Desactivar cuenta").
  - `link`: sin fondo, texto `royal` 15–16 px 800, alto mínimo 44.
- Tamaños: `lg` 56–58, `md` 46–50, `sm` 40.
- Estados: hover oscurece 4 % (`filter: brightness(0.96)`); presionado `scale(0.97)`; deshabilitado fondo `surface`, texto `ink-soft`, sin sombra; cargando: texto reemplazado por 3 puntos animados, mismo ancho.
- Con ícono: ícono a la izquierda, gap 8.

### 7.2 `IconButton`
Círculo de 48–54 px, fondo `surface`, `shadow-float`, ícono navy 20–22. **Siempre** con `aria-label`. Dentro de tarjetas blancas: fondo `sky` sin sombra.

### 7.3 `TextField`, `TextArea`, `Select`
- Fondo `surface` sobre `sky`, o `sky` sobre `surface`. Sin borde visible en reposo (`border: 2px solid transparent` para que el foco no mueva el contenido).
- Foco: borde 2 px `royal`.
- Error: borde 2 px `coral-dark` + mensaje debajo con ícono de círculo de alerta, 14 px 700 `coral-dark`, enlazado con `aria-describedby` y `aria-invalid`.
- Etiqueta siempre visible arriba (`label`), salvo campos con contexto evidente (búsqueda), que usan etiqueta oculta visualmente.
- Opcionales: "(opcional)" en peso 600 `ink-soft` dentro de la etiqueta.
- Contraseña: botón de ojo dentro del campo a la derecha.
- Código de invitación: Fredoka 20–28 px, `letter-spacing: .14em`, mayúsculas, se muestra con guion en medio (`K7MQ-3XPA`) pero se guarda sin él.

### 7.4 `SegmentedControl`
Pista con padding 5 y fondo `surface` (sobre sky) o `sky` (sobre blanco); segmento activo en `pink` (o blanco con sombra leve si la pista es `sky`). Usar `role="tablist"` cuando cambia de vista y `radiogroup` cuando es un valor de formulario. Usos: tipo de catálogo, precisión de fecha, estado en biblioteca, Entrar / Crear cuenta, Mapa / Lista.

### 7.5 `Chip`
- `place`: fondo `blue-tint`, ícono `MapPin`.
- `item`: fondo `cream`, ícono de tipo.
- Removible: botón de 32 px con `X` y `aria-label="Quitar …"`.
- Agregar: borde punteado 2 px `dash`, texto "+ Agregar".
- Filtro activo: fondo `navy`, texto blanco, termina en "×" (ej. "Quién: Vera ×").

### 7.6 `StatusPill`
| Estado | Fondo | Texto |
|---|---|---|
| Pendiente | `blue-tint` | `navy` |
| Viendo / Jugando | `cream` | `amber-dark` |
| Visto / Vista / Jugado | `mint` | `success` |
| Sin estado | `tint` | `navy-2` |

En la lista del grupo, la píldora es un botón que abre un menú con los 3 estados.

### 7.7 `Avatar` y `AvatarStack`
Iniciales en Fredoka 600 sobre el color de integrante. Con foto: la foto ocupa el círculo. Pila: solape −12 px con borde blanco de 3 px. Cuenta desactivada: avatar en `tint` con iniciales `ink-soft` y etiqueta "cuenta desactivada".

### 7.8 `GroupSwitcher`
- Móvil: píldora blanca de 54 px con pila de avatares (38 px), nombre del grupo en Fredoka 18 y chevron. Al tocar abre una hoja inferior con la lista de grupos (cada fila: avatares, nombre, tipo), "Crear grupo" y "Tengo un código".
- Escritorio: tarjeta blanca dentro de la barra lateral con avatares, nombre y tipo. Abre un menú desplegable con el mismo contenido.

### 7.9 `BottomNav` (móvil)
Píldora flotante a 14 px de los bordes y 16 px del borde inferior (más `env(safe-area-inset-bottom)`), alto 76, fondo blanco, `shadow-nav`, 4 ítems con ícono 24 + etiqueta 13. Activo: burbuja `pink` (radio 30) y peso 800. `aria-current="page"` en el activo. El contenido de la pantalla debe dejar al menos 100 px libres abajo.

### 7.10 `Sidebar` (escritorio)
Ancho 290 px con margen de 14 px (la barra queda flotando con radio 34), fondo `royal`, texto blanco. Contenido: logo sobre azul + "SilkLink" (Fredoka 26), `GroupSwitcher`, navegación del grupo (ítems de 48 px, Fredoka 17; activo con fondo `pink` y texto navy), separador, accesos (Mi biblioteca, Papelera, Ajustes del grupo; 46 px Nunito 15 800) y abajo la tarjeta de la cuenta (avatar + nombre + "Mi cuenta"). Una mancha decorativa `royal-2` detrás.

### 7.11 `Card`
Fondo `surface`, radio 26–30, `shadow-card`, padding 10–22. Variante `pastel` (fondo `pink`/`cream`/`mint`, sin sombra) para avisos y secciones destacadas.

### 7.12 `Sheet` (móvil) y `Dialog` (escritorio)
- Móvil: los formularios (nuevo recuerdo, nuevo plan, agregar) ocupan pantalla completa con cabecera "Cancelar · Título · Guardar". Las selecciones cortas (cambiar grupo, filtros, estado) usan hoja inferior con radio superior 32 y asa.
- Escritorio: diálogo centrado, ancho máx. 820–1000, radio 40, fondo blanco, padding 28–30, fondo detrás `--overlay`. Botón cerrar circular `sky` arriba a la derecha.
- Accesibilidad: Radix Dialog (foco atrapado, Escape cierra, devuelve el foco). Acciones destructivas usan `role="alertdialog"`.

### 7.13 `PolaroidNode` (mapa)
- Tarjeta blanca de 128 px (móvil) o 156 px (escritorio), padding 8–9 y 12 abajo, radio 22–26, `shadow-polaroid`, rotación entre −4° y 4° (determinística: se calcula con un hash del `id`, nunca aleatoria en cada render).
- Foto (miniatura) 112×88 / 138×104, radio 16–18. Sin foto: bloque `lilac` con el ícono `ImagePlus` en `navy` al 40 %.
- Título Fredoka 15–16, fecha Nunito 13 700 `ink-soft`.
- Seleccionado: anillo 3 px `coral` con separación de 5–6 px (`outline`).
- Movido por otra persona: borde punteado 3 px de su color + etiqueta con su nombre arriba a la izquierda.
- Sticker opcional (`sticker-sol.svg`, 34–38 px) en el borde derecho: aparece si el recuerdo tiene 3 o más conexiones. Es solo decoración.
- Es un `<button>` (o `<a>` si se usa `?r=`) con `aria-label="Abrir recuerdo: {título}"`.

### 7.14 Hilo (arista del mapa)
Curva cuadrática entre los centros de las fotos, con el punto de control desplazado +36 px hacia abajo (efecto de hilo que cuelga). Trazo `royal`, 3 px, `stroke-linecap: round`, `stroke-dasharray: 0.5 10` (se ve como puntos). Etiqueta opcional: píldora blanca con sombra, DM Serif Display itálica 17 px `coral-dark`, en el punto medio de la curva.

### 7.15 `DateTag`
Etiqueta tipo calendario en la esquina superior derecha de la foto grande del detalle: tarjeta blanca 58 px, radio 18, rotada 6°, mes en `badge` `coral-dark` y día en Fredoka 24. Solo para recuerdos con precisión `day`. Con `month` muestra mes y año corto ('22); con `year` no se muestra.

### 7.16 `StarRating`
- **Lectura compacta** (`RatingChip`): píldora 30–32 px con avatar 24–26, una estrella llena 14–15 px y el número con coma decimal ("4,5"). Sin nota: fondo `tint` y texto "n/a" (el lector dice "sin evaluar", T-98). Promedio del grupo: píldora `cream` "Juntos 4,3 ★" en `amber-dark`.
- **Nota global**: estrella `star-empty` rellena + "3,6 mundial" en `ink-soft`.
- **Entrada** (ficha y biblioteca): 5 estrellas de 40–46 px (área táctil ≥ 44), con el número grande al lado (Fredoka 22–24). Tocar la mitad izquierda de una estrella = media estrella. Arrastrar horizontalmente ajusta en pasos de 0,5. Teclado: `role="slider"` con `aria-valuemin=0.5`, `aria-valuemax=5`, `aria-valuenow`, `aria-valuetext="4,5 de 5 estrellas"`, flechas ±0,5, Inicio/Fin. Botón "Quitar" a la derecha del título "Tu nota".
- Estrella llena: `mustard` + contorno 1 px `mustard-line`. Media: relleno `tint` + mitad izquierda `mustard`. Vacía: `tint` + contorno `star-empty`.

### 7.17 `PosterCard` y `Poster`
Póster 2:3 con radio 16–22. Sin imagen: bloque de color derivado del título (hash → uno de `royal`, `mustard`, `lilac`, `coral-light`, member-4) con el título en Fredoka abajo a la izquierda. Imágenes con `<img loading="lazy" decoding="async">`, `width`/`height` fijos para no mover el diseño, `srcset` cuando la fuente ofrezca tamaños (TMDB `w185`/`w500`) y `alt="Póster de {título}"`.

### 7.18 `PlanTicket`
Fila con "talón" a la izquierda (76 px de ancho, radio 22, fondo pastel rotativo `pink`/`blue-tint`/`cream`) que muestra día de la semana (badge), número (Fredoka 30) y mes (badge); a la derecha título Fredoka 17–18, hora en 800, chip de item y recordatorios con ícono `Bell`.

### 7.19 `EmptyState`
Tarjeta `pink` (o la del contexto) con Seda en la pose adecuada (96–120 px), título Fredoka 18–19 y una frase de acción. Nunca más de un estado vacío por pantalla.

### 7.20 `Banner`
Fila con radio 20–26 y padding 12 × 16: `mint`/`success` (éxito o tranquilidad), `cream`/`amber-dark` (aviso), `surface`/`coral-dark` con ícono de alerta (error).

### 7.21 `Switch`
Pista 54×32, radio 16, `royal` encendido / `switch-off` apagado, perilla blanca 26 px con sombra. `role="switch"` real (input checkbox) con etiqueta clicable de toda la fila.

### 7.22 `Toast`
Píldora navy con texto blanco 15 px 700 abajo al centro (encima de la barra inferior en móvil), 4 s. Para deshacer: botón "Deshacer" en `mustard`. Usar `sonner` o equivalente accesible.

---

## 8. Seda, la mascota

Archivos en `assets/seda-*.svg`. Crear un componente `<Seda pose="hola" size={96} />` que renderice el SVG inline (para poder usar `aria-hidden` o `aria-label`).

| Pose | Archivo | Dónde |
|---|---|---|
| `hola` | `seda-hola.svg` | Entrar, inicio sin grupos, ajustes del grupo, sobre el botón "+" del mapa con el globo "¿Qué vivieron hoy?" (móvil, solo si el grupo tiene menos de 3 recuerdos o la primera vez de la sesión) |
| `tejiendo` | `seda-tejiendo.svg` | Invitación, portada de escritorio, consejo de conectar recuerdos, al crear una conexión (aparece 1 s) |
| `durmiendo` | `seda-durmiendo.svg` | Listas vacías (catálogo, planes, papelera vacía) |
| `celebrando` | `seda-celebrando.svg` | 5 estrellas, plan convertido en recuerdo, primer recuerdo del grupo |
| `sorprendida` | `seda-sorprendida.svg` | Recuperar contraseña, "¿Se hizo?", diálogo de desactivar cuenta, errores |

Reglas: nunca tapa contenido ni botones; máximo una Seda por pantalla; decorativa (`aria-hidden="true"`) salvo cuando reemplaza un texto; tamaño entre 56 y 200 px.

### 8.1 Ilustraciones (T-71)

En la app Seda es siempre una ilustración del dueño (T-72): `src/assets/seda/*.webp`, 480 px las poses recortadas con fondo transparente y 720 px las escenas con fondo. Las cinco poses de la tabla de arriba también (`hola.webp`, `sorprendida.webp`…); los SVG de `docs/diseno/assets` quedan solo como referencia del diseño y ya no se usan en la app. Las escenas van en tarjeta redondeada (`radius-card`, `shadow-card`) y pueden medir hasta 320 px.

| Ilustración | Tipo | Dónde |
|---|---|---|
| `lupa` | pose | "No encontramos…" en Agregar, ficha inexistente, página no encontrada |
| `enredada` | pose | "Algo se enredó", invitación inválida, enlace de restablecer vencido |
| `lata` | pose | Sin conexión |
| `llave` | pose | Recuperar y restablecer contraseña |
| `sobre` | pose | Invitación (`/invitar/:code`) |
| `corazon` | pose | Pareja completa (tarjeta de invitación), app instalada |
| `despedida` | pose | Desactivar cuenta, cuenta desactivada |
| `caja-recuerdos` | pose | Mapa vacío |
| `sonadora` | pose | Mi biblioteca vacía |
| `hola` / `tejiendo` / `durmiendo` / `celebrando` / `sorprendida` | pose | Las mismas pantallas de la tabla de arriba |
| `casa` | escena | Inicio sin grupos (escritorio) |
| `ovillo-en-curso` / `ovillo-pendiente` / `ovillo-terminado` | pose | Sección vacía del catálogo: "Viendo/Jugando", "Pendientes" y "Vistas/Jugados" (T-73) |
| `sofa` | escena | Sin uso por ahora |
| `papelera` | escena | Papelera vacía (16:9) |
| `estrellas` | escena | Sin uso por ahora |
| `celular` | escena | Instalar la app |
| `bitacora` | pose | Actividad: junto al título o en el estado vacío (T-85) |
| `picnic` | escena | Planes vacío (16:9) |
| `mochila` | pose | Plan nuevo |
| `campana` | pose | Título de Notificaciones en Mi cuenta |
| `hamaca` | pose | Pie de la pantalla Más (móvil) |
| `ovillo-lilac` / `ovillo-pink` / `ovillo-cream` / `ovillo-mint` | ícono | Recuerdo sin foto (lista y polaroid); el color sale del id |

---

## 9. Patrones de pantalla

- **Móvil:** fondo `sky`, cabecera con selector de grupo (pantallas de grupo) o botón volver + título (pantallas internas), contenido con margen 14–16 y barra inferior flotante. Acciones principales de lista como botón píldora flotante mostaza abajo a la derecha, 16 px sobre la barra ("Agregar", "Nuevo plan") o botón circular de 64 px ("+" del mapa).
- **Escritorio:** `Sidebar` + contenido. Cabecera del contenido con título (con palabra destacada), filtros a la derecha y acción principal mostaza. Detalles en panel derecho de 420–440 px (radio 36, margen 14) o en columna derecha de ancho 1fr.
- **Formularios largos:** móvil pantalla completa; escritorio diálogo de dos columnas.
- **Carga:** esqueletos con la forma final (tarjetas y pósters en `tint`, pulsando suavemente). Nada de spinners en pantallas completas. Al abrir la app, antes de que corra el JS, `index.html` muestra un esqueleto genérico: barra lateral, título y tres tarjetas en escritorio; selector de grupo, título, tres tarjetas y barra inferior en móvil (T-88).
- **Errores de carga:** `Banner` de error en lugar del contenido con botón "Reintentar".
