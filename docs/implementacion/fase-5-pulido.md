# Fase 5 · Pulido

**Objetivo:** cerrar el MVP: actividad del grupo, filtros del mapa, todos los estados globales, accesibilidad, rendimiento en móvil y una revisión final completa contra spec y mockups.

**Prerrequisito:** Fases 0–4 completas.

**Spec:** `specs/02` R-MR-25..28; `specs/05` §3 (R-PL-01..05), §4 (R-PL-07..09), §8 (R-PL-22), §9 (R-PL-23..24), AC-PL-06.

**Diseño:** `pantallas.md` C7, F6, G; `sistema-visual.md` completo (sobre todo §1 reglas, §2 contraste, movimiento y reglas de Seda). Mockups `ActividadMovilB`, `PapeleraEscritorioB`.

---

## Tareas

### 5.1 Actividad del grupo (F6, R-PL-22)
- [x] `/g/:groupId/actividad`: `GET /api/g/:groupId/actividad?antes=<id>`, `activity_log` del grupo, 100 por página, ordenado por `id desc` (índice `activity_by_group`), con "Ver más" (paginación por cursor: `id < ?antes`; no `OFFSET`, que en D1 cuenta como filas leídas).
- [x] Agrupar por día en la zona del perfil ("Hoy", "Ayer", "{día} {fecha}"). Hora relativa con `formatDistanceToNowStrict` de date-fns en español.
- [x] Texto por `action` con el mapa exacto de F6 en `features/actividad/textos.ts` (prueba unitaria por acción). Acción desconocida → no se muestra (y `console.warn` solo en desarrollo).
- [x] Enlace al elemento solo si sigue activo: la API consulta en lote los `entity_id` por tipo (`memories`, `group_items`, `plans`) con `deleted_at IS NULL` y devuelve `linkable: boolean` en cada fila.
- [x] Escritorio: columna de 720 px; en la papelera de escritorio, la columna derecha muestra las últimas 20 acciones.
- [x] Verificar que las notas no generan actividad (F6) y que mover un nodo tampoco (Fase 2).

### 5.2 Filtros del mapa (C7, R-MR-25)
- [x] Estado de filtros en la URL (`?quien=uuid,uuid&desde=2024-01&hasta=2024-12&item=uuid&q=texto`) para que se puedan compartir y sobrevivan a recargar.
- [x] Función pura `matchesFilters(memory, links, filtros)` en `features/mapa/filtros.ts` con pruebas: autor (`created_by`), rango por mes sobre `happened_on`, item vinculado, texto en título y cuerpo (sin distinguir mayúsculas ni tildes: `normalize("NFD").replace(/\p{Diacritic}/gu, "")`).
- [x] En el lienzo, los que no cumplen: `opacity: 0.2` y sin interacción de arrastre; las conexiones se mantienen visibles (AC-MR-07). En la vista lista: se ocultan.
- [x] Hoja C7 con "Limpiar" y "Ver {n} recuerdos". Chips activos en la vista lista (C2) y botones "Quién: todos" / "Cuándo" en la cabecera de escritorio (C1).

### 5.3 Estados globales (G)
- [x] Sin conexión: hook `useOnline()` (`navigator.onLine` + eventos); banner navy fijo arriba con el texto de G; deshabilitar todos los botones de guardar mediante un contexto (`useCanSave()`).
- [x] Actualización disponible (R-PL-09): toast persistente de G conectado al service worker (`registration.waiting` → `postMessage({type: "SKIP_WAITING"})` → recargar en `controllerchange`; patrones §14).
- [x] `errorElement` de React Router en la raíz y en el layout de `(app)` con Seda `sorprendida` y los textos de G; ruta comodín `*` (no encontrada) con Seda `durmiendo`.
- [x] `/offline` (R-PL-07) ya existe desde la Fase 0: revisar que el precache incluya la página, las fuentes y los SVG de Seda.
- [x] Revisar que **toda** pantalla tenga sus estados de carga, vacío y error según `pantallas.md` (hacer una tabla de verificación en el PR).

### 5.4 Accesibilidad (R-PL-05)
- [x] Recorrer cada pantalla solo con teclado: orden de foco lógico, foco visible (estilo de `tokens.css`), `Esc` cierra hojas y diálogos, el foco vuelve al disparador.
- [x] Botones de ícono con `aria-label` (errores comunes 58). Imágenes de recuerdos con `alt` = título del recuerdo; decorativas (manchas, Seda) con `alt=""` y `aria-hidden`.
- [x] Anuncios para lector de pantalla en cambios en vivo (toasts de sonner ya usan `aria-live`); presencia "{Nombre} está mirando" en una región `aria-live="polite"`.
- [x] `prefers-reduced-motion`: sin animaciones de Seda ni rotaciones animadas (tokens ya lo definen; comprobar componentes con animaciones propias).
- [x] Ejecutar `@axe-core/playwright` en las pantallas principales dentro de los E2E (agregar como dependencia de desarrollo y registrarlo). Cero violaciones "serious" o "critical".
- [x] Contraste: comprobar con las herramientas del navegador que no aparezca texto blanco sobre mostaza ni coral en texto < 24 px (errores comunes 54).

### 5.5 Responsivo y rendimiento
- [x] AC-PL-06: Playwright recorre todas las rutas a 360 px y comprueba `document.documentElement.scrollWidth <= 360`.
- [ ] Revisión visual a 390 px y 1440 px de **todas** las pantallas contra su mockup (capturas lado a lado en el PR).
  - **Falta:** revisión con el dueño junto con la prueba en Android.
- [x] R-MR-28 con `db:seed:grande`: medir de nuevo; si no se cumple, en este orden: miniaturas más chicas (300 px), `memo` en nodos y aristas, evitar re-render del lienzo por presencia (presencia en un componente aparte), pedir solo el recuerdo cambiado en lugar de invalidar el mapa.
- [ ] Lighthouse móvil en `/g/:groupId/mapa`, `/catalogo` y `/planes`: Performance ≥ 80, Accesibilidad ≥ 95, Best Practices ≥ 95. Anotar resultados.
  - 2026-11-04 (T-87, T-88), Lighthouse 12.8.2 móvil, build de producción en local con compresión brotli, grupo de prueba de 313 recuerdos:
    - Catálogo: Performance 83, Accesibilidad 100, Best Practices 100. ✅
    - Planes: Performance 84, Accesibilidad 100, Best Practices 100. ✅
    - Mapa: Performance 63–66 (63–74 con 20 recuerdos), Accesibilidad 95–100, Best Practices 100.
  - **Falta:** Performance ≥ 80 en el mapa. El lienzo (`@xyflow/react`) llega en un tercer archivo después del layout y de la ruta, y pintar los nodos con CPU 4× cuesta 230–560 ms de bloqueo.
- [x] Revisar el tamaño del bundle de la SPA (`vite build` con `rollup-plugin-visualizer` temporal o `--report`): `@xyflow/react` solo debe cargarse en la ruta del mapa (ruta con `lazy`).
- [ ] Revisar el tamaño del Worker (`pnpm build`) y el uso diario en el panel de Cloudflare: requests a Workers, filas leídas y escritas en D1, requests a Durable Objects y operaciones de R2, contra los límites del plan gratis (`docs/plan-cloudflare.md` §9). Anotar.
  - Worker: 460 KiB comprimido (2026-11-04, T-81). **Falta:** el uso diario del panel de Cloudflare (lo revisa el dueño).

### 5.6 Mensajes y errores (R-PL-23, R-PL-24)
- [x] Comprobar que cada código de `shared/errors.ts` y cada `RAISE(ABORT, '…')` de las migraciones tiene mensaje en `src/lib/errors.ts` (script `scripts/check-error-codes.ts` que busca los códigos en `worker/migrations/*.sql` y `shared/errors.ts` y los compara con el mapa; correrlo en `pnpm verify`).
- [x] Toda acción de guardado muestra guardando / guardado / error con "Reintentar"; las rápidas son optimistas con reversión.

### 5.7 Scripts y operación
- [x] `scripts/report-orphans.ts` (R-PL-17): lista objetos de R2 sin fila en la base (`avatars/`, `groups/`, `covers/`), **sin borrarlos**. Lee el bucket con `aws4fetch` (ListObjectsV2) y la base con `wrangler d1 execute --remote --json`.
- [x] README del repo: cómo levantar todo en local, usuarios del seed, cómo reactivar una cuenta, cómo revisar `/admin/estado`, cómo rotar `TICK_SECRET`, `BETTER_AUTH_SECRET` (cierra todas las sesiones: avisar) y las claves VAPID (invalida todas las suscripciones: avisar).
- [x] Copia de seguridad (R-PL-27): activar el workflow semanal de la Fase 0, comprobar que el archivo llega a `backups/d1/` y **probar una restauración** en una D1 temporal. Documentar también cómo usar D1 Time Travel (`wrangler d1 time-travel restore`) y cuántos días cubre en el plan gratis (**verificar**).

### 5.8 Revisión final del MVP
- [x] Recorrer **todos** los `AC-` de los specs 01–05 y marcar en una tabla (`docs/revision-mvp.md`) cómo se verificó cada uno (prueba automática con su nombre, o manual con fecha y dispositivo).
- [x] Recorrer `errores-comunes.md` punto por punto contra el código.
- [x] Revisión de seguridad por un agente o persona que no escribió el código:
  - secretos solo en el Worker (`grep -rE "SECRET|PRIVATE" src shared` sin resultados; el bundle de `dist/client` no contiene ningún valor de `.dev.vars`);
  - ningún acceso a `env.DB` fuera de `worker/src/data/` y `worker/src/auth.ts`;
  - cada tabla de usuario tiene `forbid_delete` (`SELECT name FROM sqlite_master WHERE type = 'table'` contra `SELECT tbl_name FROM sqlite_master WHERE type = 'trigger' AND name LIKE '%_forbid_delete'`);
  - cada tabla aparece en la matriz de spec 00 §5 y DB-T09 cubre todas las rutas de grupo;
  - el `GroupRoom` no acepta conexiones sin pasar por `/ws/g/:groupId` y no reenvía nada que no sea `drag`/`drop`.

**Fuera de alcance del MVP** (no implementar; si se pide, anotar como "Pendiente" en `docs/decisiones.md`): exportar datos (mencionado en el plan, no está en el spec), modo oscuro (D-11), lectura o edición sin conexión, AniList.

---

## Listo cuando
- [ ] Todas las casillas marcadas; `pnpm verify` y CI en verde.
- [ ] `docs/revision-mvp.md` con todos los AC verificados.
  - Todos verificados salvo AC-PN-03 y AC-PL-01 (en dispositivos reales, con el dueño).
- [ ] La app se usa una semana real entre dos personas sin errores bloqueantes.
