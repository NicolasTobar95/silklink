# Errores comunes (y cómo evitarlos)

Lista de trampas conocidas en este stack (Cloudflare Workers + D1 + Durable Objects + R2, plan gratis). Revísala antes de cada fase.

## Autenticación y sesión
1. **Confiar en la SPA para autorizar.** El *loader* que redirige a `/entrar` es solo comodidad. Toda ruta de `/api` vuelve a validar sesión (`requireActor`) y permisos (guardas de `data/`).
2. **Hash de contraseña en JS** (scrypt, bcrypt, argon2 en WASM). Supera los 10 ms de CPU y la ruta falla con "Exceeded CPU Limit". Usa el PBKDF2 de Web Crypto (patrones §4.2).
3. **Bajar iteraciones de PBKDF2 "para que quepa"** por debajo del plan B. Se usan 100.000; solo si aparecen errores de CPU al entrar se baja a 50.000 y se avisa al dueño (T-25). Menos que eso es una decisión de seguridad del dueño.
4. **Cookies que no llegan.** La SPA y la API deben tener el mismo origen (con `@cloudflare/vite-plugin` en local, Custom Domain en remoto). `useSecureCookies` apagado solo en `development`.
5. **Enlaces de correo que no funcionan.** `APP_URL` mal configurado en el entorno, o `callbackURL` que no es una ruta interna. Revisa `baseURL` de Better Auth en cada entorno.
6. **`next` abierto.** `/entrar?next=https://malo.com` es una redirección abierta. Acepta solo rutas que empiecen con `/` y no con `//`.
7. **Cuenta desactivada que sigue entrando.** Desactivar debe revocar las sesiones **y** el hook `session.create.before` debe rechazar nuevas; `requireActiveUser` lo vuelve a comprobar en cada request.
8. **"No puedo crear la cuenta".** El correo no está en `ALLOWED_EMAILS` del entorno (R-CG-03), o tiene espacios o mayúsculas distintas en la lista y el helper no los normaliza. La app no envía correos (D-19): no busques un correo de verificación.

## Base de datos (D1) y permisos
9. **Consultar D1 fuera de `data/`.** Es saltarse la seguridad: no hay RLS detrás. ESLint lo bloquea; no lo desactives con un comentario.
10. **Olvidar `group_id = ?` en un `UPDATE`.** `UPDATE memories SET … WHERE id = ?` deja editar un recuerdo de otro grupo si alguien adivina el id. Siempre `WHERE id = ? AND group_id = ?`.
11. **Olvidar `deleted_at IS NULL`.** Las filas borradas siguen en la tabla. Toda consulta de pantalla normal debe filtrarlas; solo la papelera las pide.
12. **Leer, decidir en JS y escribir.** Entre la lectura y la escritura otro request puede cambiar los datos (cupo del grupo, usos de invitación, convertir plan dos veces). Usa SQL condicional en un solo `db.batch` (patrones §5.2).
13. **Usar `changes()` para encadenar sentencias de un batch.** Solo mira la sentencia anterior. Usa una marca de operación.
14. **Pensar que `db.batch` es una transacción interactiva.** No puedes leer un resultado y decidir la siguiente sentencia dentro del batch. Todo debe estar decidido al armarlo.
15. **Contar integrantes sin excluir desactivados.** "Integrante activo" = `left_at IS NULL` **y** perfil sin `deactivated_at` (spec README, glosario).
16. **Notas filtradas.** Nunca leas `user_ratings` de otro usuario fuera de `groupItemsWithRatings`. Ninguna función de `data/` acepta un `userId` ajeno para leer `user_items` o `user_ratings`.
17. **Columnas sensibles en el body.** Si el esquema Zod de entrada acepta `groupId`, `createdBy` o `deactivatedAt`, alguien los va a mandar. Esquemas `.strict()` con solo las columnas editables.
18. **Fechas como texto o `Date` en D1.** Los instantes son `integer` en milisegundos UTC (`mode: "number"` en Drizzle, nunca `"timestamp"`).
19. **Booleanos y JSON sin validar al leer.** D1 devuelve `0/1` y texto JSON. Parséalos con Zod al salir de `data/`.
20. **Editar migraciones ya aplicadas.** Rompe staging y producción. Crea una migración nueva.
21. **Olvidar los triggers** al crear una tabla (Drizzle no los genera): `forbid_delete`, `set_updated_at`, `check_group_consistency`. La prueba DB-T04 recorre todas las tablas de usuario.
22. **Consultas sin índice.** El plan gratis cuenta filas leídas (5 M/día). Un `SELECT` sin índice por `group_id` lee la tabla entera en cada request. Revisa con `EXPLAIN QUERY PLAN`.
23. **`wrangler d1 execute --remote` para "arreglar" algo a mano.** Solo scripts versionados en `scripts/` o migraciones.

## Tiempo real (`GroupRoom`)
24. **"No llegan los cambios".** El servicio no llamó `room.notify(...)` después del batch, o lo llamó sin `waitUntil` y el Worker terminó antes.
25. **Mandar datos por el socket.** El evento lleva solo `{table, id, op}`. El cliente vuelve a pedir por la API, que aplica las guardas.
26. **Pasar cabeceras del navegador al DO.** Construye un `Request` nuevo con solo `x-silklink-member`; si no, alguien puede inventar su propio `userId`.
27. **Integrante que sale y sigue recibiendo eventos.** `leaveGroup`, `removeMember` y `deactivateAccount` deben llamar `room.kick(userId)`.
28. **Sockets que no se cierran** al cambiar de grupo: eventos duplicados. Cerrar en la limpieza del efecto.
29. **Spam de escrituras al arrastrar nodos.** Durante el arrastre solo mensajes `drag` por el socket; una sola escritura al soltar.
30. **Guardar estado importante en memoria del DO.** Con hibernación se pierde. Lo que importa vive en D1 o en `serializeAttachment`.

## Límites del plan gratis
31. **"Exceeded CPU Limit".** Algo hace demasiado trabajo en una invocación: hash, firmar muchas URLs, armar JSON gigante, cifrar push en el tick. Mide con `wrangler tail` y las métricas del panel.
32. **Worker de más de 3 MB.** Una dependencia pesada (SDK de AWS, `web-push`, librerías de Node). CI avisa a los 2,5 MB. Revisa el bundle antes de agregar paquetes.
33. **Más de 50 subrequests.** El tick reparte a lo sumo 40 envíos por ejecución.
34. **Gastar los 100.000 requests diarios.** Servir imágenes por el Worker, invalidar todo el grupo por cada evento, sondear la API. Imágenes directo a R2 con URL firmada.

## Fechas
35. **`new Date("2024-02-14")`** es medianoche UTC: en Chile se ve como 13 de febrero. Usa `formatMemoryDate` (patrones §8).
36. **Formatear en el Worker sin zona.** El Worker corre en UTC. Toda fecha visible (incluidos los textos de push) usa la zona del destinatario.
37. **Hora del plan.** Lo que el usuario escribe está en su zona: conviértelo con `localToUtc` antes de guardar.

## Fotos y R2
38. **Subida bloqueada por CORS.** Configura CORS del bucket con los orígenes de localhost:5173, staging y producción.
39. **`SignatureDoesNotMatch` al subir.** El `Content-Type` del PUT debe ser idéntico al firmado (`image/webp`) y el tamaño igual al declarado.
40. **Registrar fotos que no se subieron.** `POST /api/g/:groupId/fotos` comprueba con `BUCKET.head` antes de insertar.
41. **HEIC en iPhone.** Con `accept="image/jpeg,image/png,image/webp"` Safari convierte a JPEG al elegir. Pruébalo en un iPhone real.
42. **Fotos borradas en R2.** No se borran objetos (principio 1). Solo `deleted_at` en la fila.

## Catálogo
43. **Exponer la clave de TMDB o IGDB** llamando desde el navegador. Todo pasa por `/api/catalogo/*`.
44. **Notas globales en otra escala.** Siempre normalizar a 0–5 al importar (`tmdbTo5`, `igdbTo5`).
45. **Duplicados en la lista.** `addGroupItem` hace upsert por `(group_id, catalog_item_id)` y restaura si estaba borrado.
46. **Cambiar estado del grupo al evaluar** (o al revés). Son conceptos separados (spec 03, tabla de conceptos).
47. **Caché que no funciona en `*.workers.dev`.** La Cache API solo sirve en dominios propios.

## Push
48. **Pedir permiso al cargar la página.** El navegador lo bloquea y el usuario lo rechaza. Solo tras tocar "Activar".
49. **iPhone sin instalar.** No hay `PushManager`: muestra la guía `/instalar`.
50. **Doble envío.** Reclamar con `UPDATE … WHERE claimed_at IS NULL … RETURNING` y marcar `sent_at` al terminar.
51. **Suscripciones muertas.** 404/410 → `disabled_at`.
52. **`/internal/*` sin secreto.** Está expuesta a internet: siempre `internalAuth` con comparación de tiempo constante.

## UI
53. **Colores sueltos** en componentes. Solo tokens.
54. **Texto blanco sobre mostaza** o **coral en texto chico**. Prohibido (sistema visual §1).
55. **Bordes en tarjetas.** El estilo es sin bordes, con sombra suave.
56. **Rotaciones aleatorias** en cada render: los nodos "tiemblan". Usa `nodeRotation(id)`.
57. **Contenido tapado por la barra inferior** en móvil. Deja 100 px + `safe-area-inset-bottom` libres.
58. **Botones de ícono sin `aria-label`.**
