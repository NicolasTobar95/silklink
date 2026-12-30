// Handlers de MSW para TMDB, IGDB y Twitch (fase 3, tarea 3.2). Usan las mismas respuestas que las pruebas
// del Worker (tests/fixtures/catalogo.ts); una URL que no es de esas APIs sigue de largo.
import { http, passthrough } from "msw";
import { respuestaExterna } from "../fixtures/catalogo";

export const catalogoHandlers = [
  http.all(/^https:\/\/(api\.themoviedb\.org|api\.igdb\.com|id\.twitch\.tv)\//, async ({ request }) => (await respuestaExterna(request)) ?? passthrough()),
];
