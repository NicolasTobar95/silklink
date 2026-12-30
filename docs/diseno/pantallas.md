# Pantallas de SilkLink

> Para cada ruta: mockup de referencia, estructura, datos, estados e interacciones. Los textos entre comillas son **exactos** (copiar tal cual). Las reglas `R-…` remiten al spec.

Convención de rutas: todas las pantallas de grupo cuelgan de `/g/[groupId]/…`. En móvil (< 1024 px) se usa la barra inferior; en escritorio, la barra lateral.

---

## A. Acceso

### A1 · Entrar `/entrar`
**Mockups:** `EntrarMovilB`, `EntrarEscritorioB`.
- Móvil: logo arriba; título "Hola de *nuevo*" con Seda `hola` a la derecha; campos Correo y Contraseña (con ojo); link "¿Olvidaste tu contraseña?" alineado a la derecha; botón principal "Entrar"; abajo "¿Primera vez? **Crear una cuenta**".
- Escritorio: dos columnas. Izquierda: panel `pink` redondeado (radio 40, margen 16) con logo, `display` "Guarden lo que viven *juntos*", frase "Recuerdos unidos con hilos, las pelis y juegos que quieren compartir y los planes que vienen." y Seda `tejiendo` con una polaroid. Derecha: control segmentado "Entrar | Crear cuenta" (cambia de ruta), formulario de ancho máx. 420.
- Error de credenciales: `Banner` de error "Correo o contraseña incorrectos." sobre los campos (R-CG-04).
- Parámetro `next`: se conserva en los links a registro y recuperación.

### A2 · Crear cuenta `/registro`
**Mockup:** `RegistroMovilB` (escritorio: misma columna derecha de A1 con la pestaña "Crear cuenta" activa).
- Botón volver (sin indicador de pasos: el registro es un solo paso, D-19).
- Si viene de una invitación (`next=/invitar/{code}`): tarjeta `pink` con avatares del grupo y "{Nombre} te invitó a **{grupo}**. Al terminar entras directo." (datos de `invitePreview`, solo si el código es válido; si no, no se muestra).
- Título "Crea tu *cuenta*". Campos: "¿Cómo te llamamos?" (nombre visible), "Correo", "Contraseña". Validación en vivo de la contraseña al salir del campo: "Mínimo 8 caracteres, con una letra y un número."
- Banner informativo con ícono reloj: "Tu zona horaria: **{ciudad}**. La puedes cambiar después." (ciudad = último segmento de la zona IANA detectada, con guiones bajos como espacios).
- Botón "Crear cuenta" (abajo, pegado al margen). Al terminar entra directo a `next` o `/inicio`.
- Correo fuera de la lista (`registration_closed`, R-CG-03): `Banner` de error "Este correo no tiene acceso a SilkLink." sobre los campos.

### A3 · Verificar correo
Eliminada (D-19): no hay verificación de correo. El mockup `VerificarMovilB` ya no se implementa, pero su composición (tarjeta blanca de 520 px sobre `sky` en escritorio, Seda arriba, título y texto centrados) sigue siendo el patrón de A4 y A5.

### A4 · Recuperar y restablecer `/recuperar`, `/restablecer`
Sin mockup propio: patrón de `VerificarMovilB` (ver A3).
- `/recuperar`: Seda `sorprendida`. "¿Olvidaste tu *contraseña*?", "Pídele a quien administra SilkLink un enlace para crear una nueva. Te lo manda por mensaje y sirve por 1 hora." Botón secundario "Volver a entrar" → `/entrar` (conserva `next`). Sin formulario (R-CG-05).
- `/restablecer`: "Nueva *contraseña*", campo con la misma validación de A2, botón "Guardar contraseña". Al guardar → `/entrar` con toast "Listo, ya puedes entrar."
- `/restablecer` con token vencido o usado: `Banner` de error "Ese enlace ya no sirve. Pide uno nuevo." y botón "Volver a entrar".

### A5 · Cuenta desactivada `/cuenta-desactivada`
Patrón de A3 con Seda `durmiendo`: "Tu cuenta está *desactivada*", "Tus recuerdos siguen guardados en tus grupos. Si quieres volver, escríbele al administrador." Botón "Volver al inicio" → `/entrar`.

---

## B. Inicio e invitaciones

### B1 · Inicio sin grupos `/inicio`
**Mockups:** `InicioMovilB`, `InicioEscritorioB`.
- Si el usuario tiene grupos, `/inicio` redirige a `/g/{last_group_id}/mapa` (o al primer grupo activo). Esta pantalla solo se ve sin grupos.
- "Hola, *{nombre}*" + "Arma tu primer espacio compartido." + Seda `hola`.
- Tarjeta `pink` "Crear un grupo": Nombre, "¿Para quiénes?" con dos opciones grandes (Pareja: "Solo ustedes dos" / Grupo: "Amigos o familia, hasta 20"), botón "Crear y obtener invitación" → crea el grupo, crea la invitación y abre `/g/{id}/ajustes` con la invitación lista para compartir.
- Tarjeta blanca "Tengo un código": campo de código + botón royal "Unirme" + "Si te mandaron un link, ábrelo y entras directo."
- Errores del código: debajo del campo (mensajes de `lib/errors.ts`).

### B2 · Invitación `/invitar/[code]`
**Mockup:** `InvitacionMovilB` (escritorio: misma composición centrada en columna de 480 px sobre fondo `pink`).
- Autenticado y válido: avatares del grupo (+ círculo punteado "?" que representa a la persona invitada), Seda `tejiendo`, "{Invitante} te invitó a", título "{nombre del grupo}" con la última palabra destacada, píldora "{Pareja|Grupo} · {n} integrantes", botón "Unirme al grupo", link "Ahora no" → `/inicio`, y "Entraste como {nombre} · vence el {fecha}".
- Anónimo: igual pero sin nombre de grupo: "Te invitaron a un grupo en SilkLink" y botones "Crear cuenta" (principal) y "Entrar" (link), ambos con `next=/invitar/{code}` (R-CG-17).
- Inválida: Seda `sorprendida` y el motivo: vencida "Esta invitación ya venció. Pide una nueva.", revocada "Esta invitación ya no funciona.", llena "El grupo está completo.", sin usos "Esta invitación ya se usó.", no existe "No encontramos esa invitación." Botón "Ir al inicio".
- Ya integrante: redirige al grupo sin consumir uso.

---

## C. Mapa de recuerdos

### C1 · Mapa `/g/[id]/mapa`
**Mockups:** `MapaMovilB`, `MapaEscritorioB`.
- Móvil: lienzo a pantalla completa (debajo de todo) con manchas decorativas. Arriba flotando: `GroupSwitcher` a la izquierda y botón de ícono buscar/filtrar a la derecha. Debajo, píldora de presencia "{Nombre} está mirando" (solo si hay otra persona; con 2+ personas: avatares apilados + "{n} personas están mirando"). Abajo: botón "Lista" (izquierda) y botón circular "+" mostaza de 64 px (derecha) con Seda y el globo "¿Qué vivieron hoy?" (ver reglas de Seda). Barra inferior.
- Escritorio: `Sidebar`; cabecera "Nuestro mapa de *recuerdos*", botones "Quién: todos", "Cuándo", buscar, avatar de presencia con anillo `pink`, botón principal "Nuevo recuerdo". Lienzo a la izquierda y panel del recuerdo seleccionado a la derecha (430 px). Sin selección, el panel no se muestra y el lienzo ocupa todo. Consejo de Seda `tejiendo` en la barra lateral ("Truco · Arrastra de un recuerdo a otro para unirlos con un hilo.") mientras el grupo tenga menos de 3 conexiones.
- Nodos: `PolaroidNode`. Hilos: ver sistema visual 7.14. Controles de zoom en escritorio abajo a la derecha (3 `IconButton`: acercar, alejar, ver todo) y minimapa abajo a la izquierda (blanco, radio 20).
- Vacío (grupo sin recuerdos): Seda `celebrando` grande al centro, "Su primer recuerdo empieza *aquí*", "Puede ser el día en que se conocieron o algo de esta semana." y botón principal "Agregar el primero".
- Carga: 4 polaroids esqueleto en posiciones fijas.
- Interacciones: tocar nodo → móvil navega al detalle (C3); escritorio abre el panel y añade `?r=`. Arrastrar nodo mueve (R-MR-11). Arrastrar desde el borde del nodo (asa circular `royal` de 14 px que aparece al hover/selección) hacia otro nodo crea un hilo (R-MR-06). Doble toque en vacío → nuevo recuerdo en esa posición.

### C2 · Recuerdos en lista `/g/[id]/mapa?vista=lista`
**Mockup:** `ListaRecuerdosMovilB` (escritorio: misma lista en una columna de 720 px).
- Título "Recuerdos" + control "Mapa | Lista". Buscador "Buscar en títulos y textos". Chips de filtro (Quién, Cuándo, Peli o juego); activo: chip navy con "×".
- Agrupado por año descendente (Fredoka 20). Fila: miniatura 68 px radio 20, título h3, "{fecha corta} · {n} hilos", chevron.
- Es la alternativa accesible al lienzo (R-PL-05): todo lo que se hace en el mapa debe poder hacerse desde aquí y desde el detalle (incluido conectar, vía "Conectar con…").

### C3 · Detalle de recuerdo (móvil `/g/[id]/mapa?r=[id]`, escritorio panel)
**Mockups:** `RecuerdoMovilB`, panel derecho de `MapaEscritorioB`.
- Cabecera `pink` curva con botón volver, editar y más acciones; polaroid grande inclinada −3° con `DateTag` y sticker; puntos del carrusel (deslizar para cambiar foto; tocar abre el visor C5).
- Fecha completa en `meta` ("Miércoles 14 de febrero, 2024"; con precisión mes: "Febrero de 2024"; año: "2024"). Título Fredoka 32 con la última palabra destacada. Texto. Chips de vínculos. "Conectado con": tarjetas de 2 columnas (miniatura, título, etiqueta del hilo). Al pie: "Lo creó {nombre} · {nombre} lo editó {tiempo relativo}".
- Abajo (móvil): "Agregar fotos" (secundario) y "Conectar" (principal) → selector de recuerdo (C6).
- Más acciones (menú): "Editar", "Enviar a la papelera" (confirmación: "¿Enviar *{título}* a la papelera? Lo puedes recuperar cuando quieras." Botones "Cancelar" / "Enviar a la papelera").
- Cambio remoto mientras se edita: `Banner` cream "{Nombre} modificó este recuerdo" con "Ver cambios" y "Mantener lo mío" (R-MR-22).
- Borrado por otra persona: `Banner` "Este recuerdo fue enviado a la papelera" + "Restaurar".

### C4 · Nuevo / editar recuerdo
**Mockups:** `NuevoRecuerdoMovilB` (pantalla completa), `NuevoRecuerdoEscritorioB` (diálogo).
- Móvil: cabecera "Cancelar · Nuevo recuerdo · Guardar" (Guardar es un botón mostaza pequeño). Orden: Fotos (fila horizontal desplazable: botón "Agregar" punteado + miniaturas de 92 px; contador "{n} de 10"), Título, "¿Cuándo fue?" (segmentado Día exacto | Mes | Año + campo de fecha nativo adaptado a la precisión), "¿Qué pasó? (opcional)", "Lugares, pelis o juegos" (chips + "+ Agregar" que abre un buscador combinado: lugares escritos a mano y items de la lista del grupo).
- Escritorio: título "¿Qué vivieron *hoy*?", dos columnas (izquierda: título, fecha, texto; derecha: fotos con zona de arrastre, vínculos, "Conectar con"). Pie: "Aparecerá en el mapa junto a **{recuerdo más cercano por fecha}**." y botones.
- Fotos subiendo: miniatura con "Achicando…" y barra de progreso `royal`; error: miniatura con "No se pudo subir" y botón "Reintentar".
- Editar: mismo formulario con "Editar recuerdo" y "Guardar cambios".
- Validación: título obligatorio ("Ponle un título"), fecha obligatoria ("¿Cuándo fue?").
- Al guardar: vuelve al mapa con el nodo nuevo seleccionado y Seda `celebrando` 1 s si es el primer recuerdo del grupo.

### C5 · Visor de fotos (sin mockup)
Pantalla completa fondo `navy` al 95 %, foto centrada `object-fit: contain`, contador "2 / 4" arriba, botón cerrar `X` blanco, flechas en escritorio, deslizar en móvil, pellizcar para zoom. Menú de la foto: "Hacer portada" (mueve a posición 0), "Enviar a la papelera".

### C6 · Conectar con… (sin mockup)
Hoja inferior (móvil) o diálogo pequeño (escritorio): buscador "Buscar un recuerdo", lista de recuerdos del grupo (miniatura + título + fecha), excluye el actual y los ya conectados (aparecen al final con "Ya conectado"). Al elegir, campo opcional "¿Qué los une? (opcional)" (máx. 40) y botón "Conectar". Seda `tejiendo` 1 s al confirmar.

### C7 · Filtros del mapa (sin mockup)
Hoja inferior "Filtrar recuerdos": Quién (avatares seleccionables), Cuándo (desde / hasta, por mes), Peli o juego (buscador sobre la lista del grupo). Botones "Limpiar" y "Ver {n} recuerdos". En el mapa, los que no cumplen se atenúan al 20 % (R-MR-25).

---

## D. Catálogo

### D1 · Lista del grupo `/g/[id]/catalogo?tipo=movie`
**Mockups:** `CatalogoMovilB`, `CatalogoEscritorioB`.
- Título por tipo: Pelis "Lo que queremos *ver*", Series "Lo que queremos *ver*", Anime "Lo que queremos *ver*", Juegos "Lo que queremos *jugar*".
- Tabs Pelis | Series | Anime | Juegos (segmentado).
- Móvil: secciones apiladas Viendo → Pendientes → Vistas, cada una con título h2 y conteo. Escritorio: 3 columnas con las mismas secciones.
- Tarjeta de item: póster 78–84×116–124, título h3, "{año} · {géneros, máx. 2}", fila de `RatingChip` por integrante activo, y en la última línea "Juntos {promedio} ★" (si hay notas) + "{global} ★ mundial". La píldora de estado (`StatusPill`) va arriba a la derecha y cambia el estado del grupo.
- Sección vacía: `EmptyState` `pink` con Seda `durmiendo`: Viendo "Nada en curso" / "¿Empezamos algo de la lista?"; Pendientes "Nada pendiente" / "Agreguen algo para ver juntos."; Vistas "Todavía nada visto" / "Lo que marquen como visto aparecerá aquí.".
- Escritorio: arrastrar una tarjeta entre columnas cambia el estado (además del menú).
- Bajo las pestañas de tipo: pestañas de estado "Todos | {Viendo|Jugando} | Pendientes | {Vistas|Vistos|Jugados}" con su conteo. "Todos" agrupa por secciones como arriba; cada estado muestra solo su sección (en escritorio, en grilla). Al lado, el botón "Filtros" (T-68, T-70).
- "Filtros" abre un panel: "Género" (etiquetas de color de los géneros de la lista), "Mi nota" (Todas | Evaluadas por mí | Sin evaluar por mí), "Promedio del grupo" (Cualquiera | 3+ ★ | 4+ ★ | 4,5+ ★) "Etiquetas" (las etiquetas del grupo en la lista, "# {etiqueta}"; solo si hay alguna, R-CA-33). "Limpiar" y "Listo". Sin resultados: "No hay nada con estos filtros." + "Limpiar filtros" (T-70).
- Vistas (T-95), como en un explorador de archivos, con tres botones de ícono (grupo "Vista": "Miniaturas", "Detalles", "Lista"). La elegida se recuerda en cada dispositivo; por defecto "Miniaturas". En móvil van a la derecha de "Filtros"; en escritorio, a la derecha de la fila "Agregado por". Las tres conservan las secciones por estado, el arrastre entre ellas (escritorio) y el menú de estado con "Etiquetas" y "Quitar de la lista".
  - **Miniaturas** (principal): grilla de pósters 2:3 (3 por fila en móvil; en escritorio desde 132 px), con el promedio del grupo en la esquina inferior izquierda del póster (burbuja `navy` al 75 % con desenfoque, estrella llena y número blanco; sin notas no hay burbuja, T-96), el avatar de quien lo agregó en la esquina inferior derecha y un botón redondo "…" arriba a la derecha que abre el menú de estado. Debajo, solo el título, centrado y siempre con el alto de 2 líneas (si no cabe, se corta con "…"), para que todas las miniaturas midan lo mismo (T-102).
  - **Detalles** y **Lista** (T-99): el año va al final del título ("Amelie 2001"), con la letra y el color del año (Nunito, `ink-soft`), y entre los dos ocupan como máximo dos filas; si no caben, se cortan con "…" (el título completo queda en el `title`). Así ninguna tarjeta ni fila crece por un título largo. Las 5 estrellas del promedio se ven siempre: vacías si nadie ha evaluado.
  - **Detalles**: la tarjeta de arriba, con el póster de 104×156 (cubre el alto mínimo de la tarjeta, 176 px) y el avatar de quien lo agregó sobre el póster (sin texto "Agregado por", T-97). Bajo el año, una fila propia con el promedio del grupo como 5 estrellas llenas, medias o vacías (18 px en móvil, 22 px en escritorio) y, en la misma fila y apoyada a la derecha, "{global} mundial" (T-98). La fila de notas tiene solo los chips de cada integrante, y ya no hay última línea.
  - **Lista**: una tabla por sección, con filas de 1 px de relleno vertical, columnas "Título" (póster 60×90 con radio de 8 px, título, año y géneros), "Juntos" (pegada al título: 5 estrellas de 24 px y debajo, en 12 px, "{global} mundial"; T-98), "Agregado por" (avatar y nombre), "Notas" (chips de cada integrante; el mío abre "Tu nota"), en la sección de terminados "{Vista|Visto|Jugado} el" ("3 nov 2026" o "—", R-CA-34), "Etiquetas" (desde 1400 px; se lleva el espacio sobrante y muestra hasta 6, T-99) y "Estado" (píldora). Las etiquetas del grupo solo se ven en esta vista; en las demás se editan desde el menú. En móvil: título, "{año} · {Vista} el {fecha}" y las 5 estrellas del promedio (16 px) bajo el título, el avatar de quien lo agregó y el botón "…". En escritorio las secciones van una debajo de otra, y una sección vacía es su aviso en una fila.
- "Agregado por" (T-95): fila a la vista bajo las pestañas de estado con "Agregado por" y los botones "Todos" y uno por integrante activo (avatar y nombre); tocar el activo vuelve a "Todos". Filtra la lista (`?por=`) como los demás filtros, pero no se cuenta en el botón "Filtros" ni lo borra su "Limpiar".
- Buscador y ruleta (T-101), a la izquierda de las vistas: botón de ícono "Ruleta" (rueda, 48 px; navy mientras está activo) y el buscador (píldora blanca con lupa, texto "Buscar", etiqueta "Buscar en la lista" y botón "Borrar búsqueda"). En escritorio van en la fila de "Agregado por", a su derecha; en móvil, en su propia fila bajo las pestañas de estado, con "Filtros" y "Agregado por" en la fila siguiente.
  - **Buscar** filtra la lista abierta en el navegador (`?q=`), sin mayúsculas ni tildes: cada palabra tiene que estar en el título, un género o una etiqueta. Se suma a los filtros. Si nada coincide: "Nada coincide con “{texto}”." y el botón "Borrar búsqueda".
  - **Ruleta** entra en un modo de selección sobre la lista (en las tres vistas): cada item muestra un círculo arriba a la izquierda (en Lista, en una columna propia a la izquierda, centrado en la fila); tocarlo lo elige (borde y check royal) y los demás se ven atenuados. Para que el borde no toque el texto (T-102), en Miniaturas se suma aire bajo el título (la portada no cambia), y en Lista las filas ganan 6 px arriba y abajo y el borde, redondeado, va por dentro de la fila. El arrastre y los menús se apagan mientras dura. Abajo, en vez de "+ Agregar", una barra navy: "Elige para la ruleta", "{n} elegidos" ("1 elegido", con " · mínimo 2" si faltan), "Todos" / "Ninguno" (lo que se ve ahora), "Cancelar" y "Girar" (mostaza, desde 2). Cambiar de tipo sale del modo.
  - **La rueda** (diálogo "Ruleta", "{n} en la rueda"): porciones con los colores claros del sistema y el título encima (cortado si es largo; sin texto desde 31 items), puntero coral arriba. "Girar" la hace dar 5 vueltas en unos 4 s (sin animación si se pidió menos movimiento) y elige al azar con `crypto.getRandomValues`. Resultado: póster, "¡Salió!", título y año; botones "Marcar como {Viendo|Jugando}" (si no lo está; avisa "Marcado como {estado}" y sale del modo), "Ver ficha", y los enlaces "Girar de nuevo" y "Girar sin este" (desde 3 items: lo quita de la rueda y vuelve a girar).
- Etiquetas del grupo (R-CA-31, T-93): chips `blue-tint` "# {etiqueta}", solo en la columna "Etiquetas" de la vista Lista (máx. 3 y "+{n}"; T-97). El menú de la píldora de estado suma "Etiquetas" (ícono de etiqueta), que abre el diálogo "Etiquetas" con la descripción "Las ven todos en este grupo. {título}": las actuales con botón "Quitar {etiqueta}" (o "Todavía no tiene etiquetas."), el campo "Nueva etiqueta" (placeholder "Por ejemplo, SOLOS"; vacío: "Escribe la etiqueta.") con "Agregar", y "Usadas en este grupo" con las demás etiquetas de la lista para ponerlas con un toque.
- Los géneros se muestran como etiquetas redondas de color, el mismo color por género en toda la app (máx. 2 en la tarjeta, 4 en la ficha) (T-69).
- Mi chip de nota abre un popover "Tu nota" con estrellas, "Quitar" y el texto de alcance de D2. Si mi nota es previa a que el item entrara a la lista o a que yo entrara al grupo (R-CA-26), el chip dice "n/a" (como lo ven los demás) y el popover muestra mis estrellas con el texto "Tu nota todavía no se ve en este grupo" y el botón de texto "Mostrarla", que la vuelve a guardar igual (T-66).
- Botón "Agregar" (móvil flotante; escritorio "Agregar {peli|serie|anime|juego}") abre D3.
- Tocar el título o póster abre la ficha (D2).

### D2 · Ficha de item `/item/[catalogItemId]`
**Mockup:** `FichaMovilB` (escritorio: panel derecho de `BibliotecaEscritorioB`).
- Cabecera `cream` curva: volver, más acciones; póster inclinado −3°; píldora del tipo ("Peli"), título, "{año} · {géneros}", "{global} mundial".
- Tarjeta "Tu nota" con `StarRating` de entrada y "Quitar". Texto: "Tu nota se ve en todos tus grupos que tengan esta {peli|serie|…}." (R-CA-21).
  - Debajo de las estrellas, botón de texto "Nota fuera de escala" (R-CA-27): abre el campo "Tu número" (ayuda "Por ejemplo 10 o −10. En los promedios cuenta como 5 o 0,5."), "Guardar" y "Cancelar". Error: "Escribe un número de −1000 a 1000, con un decimal como máximo.". Con número especial, el número reemplaza la nota junto a las estrellas (también en chips y tarjetas), con el texto "Fuera de escala: cuenta como {n} en los promedios." y el botón "Cambiar número".
  - Con temporadas evaluadas las estrellas quedan deshabilitadas con el texto "Es el promedio de tus temporadas." (R-CA-29).
- Solo series y anime: tarjeta "Tus temporadas" (R-CA-28). Una fila por temporada: "Temporada {n}", estrellas de 30 px y "Quitar". Botón de texto "Agregar temporada" (suma la siguiente, sin nota hasta evaluarla). Sin temporadas: "Evalúa cada temporada y tu nota será su promedio."; con temporadas: "Tu nota es el promedio de tus temporadas. Solo tú las ves."
- Tarjeta "En tu biblioteca" con candado "Solo tú" y segmentado Pendiente | Viendo | Vista (tocar el activo lo desmarca = sin estado).
- "En tus grupos": una fila por grupo donde está el item con su estado y "Juntos x,x ★" o "sin promedio". Botón "Llevar a otro grupo" (R-CA-14).
  - Si en ese grupo está terminado, debajo de su fila: "{Vista|Visto|Jugado} el" con un selector de fecha (vacío si no tiene; máx. hoy). Al elegir una fecha se guarda y avisa "Fecha guardada" (R-CA-34, T-97).
- "Notas privadas" (textarea, guarda al salir del campo, toast "Guardado").
- Atribución de la fuente al final en `meta` (R-CA-10).

### D3 · Agregar al catálogo
**Mockups:** `AgregarMovilB` (pantalla completa), `AgregarEscritorioB` (diálogo).
- Tipo (segmentado), buscador (enfocado al abrir), resultados (póster 40×58, título, año; "Ya está" si ya está en la lista destino; el elegido con anillo royal y check).
- Al elegir un resultado se llama a importar y aparecen "Elige la imagen" (hasta 12 opciones 2:3 + "Propia") y "Agregar a" (select con las listas de los grupos y "Mi biblioteca (privada)"; por defecto el contexto de origen).
- Escritorio: resultados a la izquierda, vista previa `cream` a la derecha con póster, título, géneros, nota global, sinopsis (máx. 4 líneas), imágenes y destino. Texto bajo el select: "Entra como pendiente. Si ya la viste, evalúala después."
- "Agregar a" siempre visible, fuera del scroll: en móvil va en el pie, sobre el botón principal; en escritorio, fijo al fondo de la vista previa (T-67).
- Botón principal: "Agregar {título} ({año})" (móvil) / "Agregar a la lista" (escritorio). Deshabilitado hasta elegir resultado.
- Pie: "¿No está? Agrégalo a mano" → D4, y atribución "Datos de TMDB" o "Datos de IGDB".
- Estados: escribiendo (< 2 caracteres) muestra "Escribe al menos 2 letras"; buscando: 4 filas esqueleto; sin resultados: Seda `sorprendida` "No encontramos “{texto}”." + botón "Agregarlo a mano"; error de API: banner "No pudimos buscar ahora." + "Agregarlo a mano".

### D4 · Agregar a mano
**Mockup:** `AgregarManualMovilB`.
- Banner `cream` con Seda: "No lo encontramos en las bases de datos. Lo creamos con lo que sepas."
- Tipo, portada opcional (2:3, recorte en el navegador), Título, "Año (opcional)", "Agregar a". Botón "Agregar a la lista" / "Agregar a mi biblioteca" según destino.

### D5 · Mi biblioteca `/biblioteca`
**Mockups:** `BibliotecaMovilB`, `BibliotecaEscritorioB`.
- Título "Mi *biblioteca*" + "Privada: solo tú la ves" con candado.
- Tabs de tipo + pestañas de estado como D1 ("Todos" incluye los sin estado) + "Filtros" con "Género" y "Mi nota" (Todas | Evaluadas | Sin evaluar) (T-68, T-70).
- Grilla de tarjetas (2 columnas móvil, auto-fill 150 px escritorio): póster con la nota del usuario en una píldora blanca arriba a la derecha (si tiene), título, píldora de estado (o "Sin estado").
- Escritorio: al elegir una tarjeta se abre la ficha (D2) en el panel derecho.
- Botón "Agregar" como en D1 (móvil flotante; escritorio "Agregar {peli|serie|anime|juego}") que abre D3 con destino "Mi biblioteca (privada)" (T-67).
- Vacía: Seda `durmiendo`, "Tu biblioteca está vacía", "Lo que evalúes o guardes para ti aparecerá aquí." + "Agregar algo".

---

## E. Planes

### E1 · Planes `/g/[id]/planes`
**Mockups:** `PlanesMovilB`, `PlanesEscritorioB`.
- Título "Lo que *viene*". Primero los "¿Se hizo?" (tarjeta blanca con Seda `sorprendida`, título del plan, fecha y hora, botón principal "Convertir en recuerdo" y dos suaves "Sí, sin recuerdo" / "No se hizo") (R-PN-05).
- "Próximos": `PlanTicket` ordenados por fecha.
- "Pasados" (al final, colapsado): tickets atenuados con su resultado ("Hecho", "Se convirtió en recuerdo" con link, "No se hizo").
- Escritorio: lista a la izquierda y detalle editable del plan seleccionado a la derecha (E2 en modo edición), con "Lo propuso {nombre}", "Cancelar plan" (danger-soft) y "Guardar cambios".
- Vacío: Seda `durmiendo`, "Todavía no hay planes", "¿Inventamos uno?" + "Nuevo plan".

### E2 · Nuevo / editar plan
**Mockup:** `NuevoPlanMovilB` (escritorio: panel derecho de `PlanesEscritorioB`).
- "¿Qué van a hacer?", Día y Hora (dos campos), ayuda "Hora de {ciudad}. Cada uno la ve en su zona horaria.", "De la lista del grupo (opcional)" (selector de item con "Cambiar"), "Recordarles" (chips seleccionables: 15 min, 1 hora, 3 horas, 1 día, 2 días, 1 semana; seleccionados en `pink` con "✓"), "Notas (opcional)".
- Si el usuario no tiene notificaciones activas en este dispositivo: `Banner` cream "Activa las notificaciones para recibir los recordatorios." + botón "Activar" (o link a `/instalar` en iPhone sin instalar).

---

## F. Grupo y cuenta

### F1 · Más `/g/[id]/mas` (solo móvil)
**Mockup:** `MasMovilB`. Tarjeta de la cuenta ("Perfil, notificaciones y cuenta") y filas grandes con ícono en mancha: Mi biblioteca ("Privada, solo tú"), Actividad ("Lo último del grupo"), Papelera ("Recupera lo borrado"), Ajustes del grupo ("Integrantes e invitaciones"), Instalar la app ("Para recibir recordatorios"; solo si no está instalada). Pie con atribución de TMDB e IGDB. En escritorio esta ruta redirige al mapa.

### F2 · Ajustes del grupo `/g/[id]/ajustes`
**Mockups:** `AjustesGrupoMovilB` (grupo con invitación), `AjustesGrupoEscritorioB` (pareja completa).
- Nombre editable (guarda con botón "Guardar" en escritorio y al salir del campo en móvil).
- "Integrantes {n} de {máx}": avatar, nombre, etiqueta "Creador/a" (owner) y "Tú". El owner ve "Quitar del grupo" en los demás (confirmación: "¿Quitar a {nombre}? Lo que creó se queda en el grupo.").
- Invitación activa (tarjeta `pink`): código grande, "{usados} de {máx} usos · vence el {fecha}", "Compartir link" (Web Share API; si no existe, copia el link y muestra toast "Link copiado") y "Copiar código", "Nueva invitación", "Revocar". Sin invitación: botón "Crear invitación". Pareja completa: tarjeta con Seda `hola`: "La pareja está completa" + "No se pueden crear invitaciones nuevas. Si quieren sumar a más gente, creen un grupo."
- "Salir o archivar": explicación y botones "Salir del grupo" y "Archivar grupo" (solo owner), ambos con confirmación.

### F3 · Mi cuenta `/ajustes`
**Mockups:** `AjustesCuentaMovilB`, `AjustesCuentaEscritorioB` (con el diálogo de desactivar abierto).
- Perfil: avatar con botón lápiz mostaza (cambiar foto: recorte cuadrado), nombre, zona horaria (select con buscador).
- Notificaciones: estado del dispositivo (mint "Activas en este teléfono" + "Probar"; cream "Este {teléfono|computador} todavía no recibe notificaciones." + "Activar"; iPhone sin instalar: link a `/instalar`), y 3 interruptores: "Recordatorios de planes" / "Antes de cada plan", "Planes nuevos" / "Cuando alguien propone uno", "Recuerdos nuevos" / "Cuando alguien agrega uno".
- Cuenta: correo, "Cambiar contraseña", "Cerrar sesión", "Desactivar cuenta" (danger-soft).
- Diálogo desactivar (`alertdialog`, Seda `sorprendida`): "¿Desactivar tu cuenta?", 3 viñetas (ver mockup), campo "Escribe tu contraseña para confirmar", botones "Cancelar" / "Desactivar" (danger). Contraseña incorrecta: error en el campo "Esa no es tu contraseña."

### F4 · Instalar la app `/instalar`
**Mockup:** `InstalarMovilB`. Solo para iPhone/iPad con Safari sin instalar. Pasos: "Toca Compartir", "Agregar a inicio", "Ábrela desde el ícono". "Requiere iOS 16.4 o superior." En Android/escritorio: botón principal "Instalar SilkLink" que dispara `beforeinstallprompt`; si no está disponible, explicar "Usa el menú del navegador y elige Instalar app."

### F5 · Papelera `/g/[id]/papelera`
**Mockups:** `PapeleraMovilB`, `PapeleraEscritorioB` (columna izquierda).
- Banner mint "Aquí nada se pierde. Puedes restaurar cualquier cosa cuando quieras."
- Filtros: Todo | Recuerdos | Fotos | Hilos | Catálogo | Planes.
- Fila: miniatura o ícono en mancha, "{Tipo} · {título}", "Lo borró {nombre} · {tiempo}", botón "Restaurar" (cream). Hilos cuyo recuerdo está borrado: botón deshabilitado con ayuda "Primero restaura el recuerdo".
- Al restaurar: toast "{Título} volvió a su lugar."
- Vacía: Seda `durmiendo`, "La papelera está vacía".

### F6 · Actividad `/g/[id]/actividad`
**Mockups:** `ActividadMovilB`, `PapeleraEscritorioB` (columna derecha; en escritorio la ruta propia muestra la lista a ancho de 720 px).
- Agrupado por día ("Hoy", "Ayer", fecha). Fila: avatar, "**{Nombre}** {acción} **{objeto}**", hora. Tocar lleva al elemento si sigue activo.
- Textos de acción por `activity_log.action`: `memory.created` "agregó el recuerdo", `memory.updated` "editó el recuerdo", `memory.deleted` "borró el recuerdo", `memory.restored` "restauró el recuerdo", `edge.created` "conectó" ("{A} con {B}"), `photo.created` "agregó {n} fotos a", `group_item.created` "agregó a la lista", `group_item.status` "marcó como {estado}", `plan.created` "propuso el plan", `plan.converted` "convirtió en recuerdo el plan", `member.joined` "se unió al grupo", `member.left` "salió del grupo". Las notas **no** generan actividad (son personales).

---

## G. Estados globales

- **Sin conexión:** banner fijo arriba (navy, texto blanco) "Sin conexión. Mostramos lo último que cargaste." y deshabilitar acciones de guardar.
- **Actualización disponible:** toast persistente "Hay una versión nueva" + "Actualizar" (R-PL-09).
- **Error inesperado:** pantalla con Seda `sorprendida`, "Algo se enredó", "Ya lo estamos revisando. Prueba de nuevo." + "Reintentar" y "Ir al inicio". Usar el `errorElement` de React Router.
- **404:** Seda `durmiendo`, "No encontramos esta página" + "Ir al inicio".
