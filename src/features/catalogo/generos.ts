// Géneros con color propio (T-69). TMDB los trae en español (y en la TV algunos combinados en inglés, como
// "Action & Adventure") e IGDB en inglés. Aquí se agrupan por género para que "Acción" tenga el mismo color y el
// mismo filtro en pelis, series, anime y juegos. Los colores son tokens (--color-genre-*); un género desconocido
// conserva su nombre y toma un color fijo según su texto.

export type Genero = { key: string; label: string; className: string };

const GENEROS: (Genero & { aliases: string[] })[] = [
  { key: "accion", label: "Acción", className: "bg-genre-accion", aliases: ["accion", "action"] },
  { key: "aventura", label: "Aventura", className: "bg-genre-aventura", aliases: ["aventura", "adventure"] },
  { key: "animacion", label: "Animación", className: "bg-genre-animacion", aliases: ["animacion", "animation"] },
  { key: "comedia", label: "Comedia", className: "bg-genre-comedia", aliases: ["comedia", "comedy"] },
  { key: "crimen", label: "Crimen", className: "bg-genre-crimen", aliases: ["crimen", "crime"] },
  { key: "documental", label: "Documental", className: "bg-genre-documental", aliases: ["documental", "documentary"] },
  { key: "drama", label: "Drama", className: "bg-genre-drama", aliases: ["drama"] },
  { key: "familia", label: "Familia", className: "bg-genre-familia", aliases: ["familia", "family", "kids", "infantil"] },
  { key: "fantasia", label: "Fantasía", className: "bg-genre-fantasia", aliases: ["fantasia", "fantasy"] },
  { key: "historia", label: "Historia", className: "bg-genre-historia", aliases: ["historia", "history"] },
  { key: "terror", label: "Terror", className: "bg-genre-terror", aliases: ["terror", "horror"] },
  { key: "musica", label: "Música", className: "bg-genre-musica", aliases: ["musica", "music", "musical"] },
  { key: "misterio", label: "Misterio", className: "bg-genre-misterio", aliases: ["misterio", "mystery"] },
  { key: "romance", label: "Romance", className: "bg-genre-romance", aliases: ["romance"] },
  { key: "ciencia-ficcion", label: "Ciencia ficción", className: "bg-genre-ciencia-ficcion", aliases: ["ciencia ficcion", "science fiction", "sci-fi"] },
  { key: "suspense", label: "Suspense", className: "bg-genre-suspense", aliases: ["suspense", "suspenso", "thriller"] },
  { key: "belica", label: "Bélica", className: "bg-genre-belica", aliases: ["belica", "war", "guerra"] },
  { key: "politica", label: "Política", className: "bg-genre-politica", aliases: ["politica", "politics"] },
  { key: "western", label: "Western", className: "bg-genre-western", aliases: ["western"] },
  { key: "pelicula-tv", label: "Película de TV", className: "bg-genre-pelicula-tv", aliases: ["pelicula de tv", "tv movie"] },
  { key: "reality", label: "Reality", className: "bg-genre-reality", aliases: ["reality"] },
  { key: "noticias", label: "Noticias", className: "bg-genre-noticias", aliases: ["noticias", "news"] },
  { key: "telenovela", label: "Telenovela", className: "bg-genre-telenovela", aliases: ["telenovela", "soap"] },
  { key: "entrevistas", label: "Entrevistas", className: "bg-genre-entrevistas", aliases: ["entrevistas", "talk"] },
  { key: "rol", label: "Rol", className: "bg-genre-rol", aliases: ["rol", "role-playing (rpg)", "rpg"] },
  { key: "disparos", label: "Disparos", className: "bg-genre-disparos", aliases: ["disparos", "shooter"] },
  { key: "plataformas", label: "Plataformas", className: "bg-genre-plataformas", aliases: ["plataformas", "platform"] },
  { key: "puzles", label: "Puzles", className: "bg-genre-puzles", aliases: ["puzles", "puzzle"] },
  { key: "estrategia", label: "Estrategia", className: "bg-genre-estrategia", aliases: ["estrategia", "strategy", "real time strategy (rts)", "turn-based strategy (tbs)", "tactical"] },
  { key: "simulacion", label: "Simulación", className: "bg-genre-simulacion", aliases: ["simulacion", "simulator"] },
  { key: "lucha", label: "Lucha", className: "bg-genre-lucha", aliases: ["lucha", "fighting", "hack and slash/beat 'em up"] },
  { key: "carreras", label: "Carreras", className: "bg-genre-carreras", aliases: ["carreras", "racing"] },
  { key: "deportes", label: "Deportes", className: "bg-genre-deportes", aliases: ["deportes", "sport"] },
  { key: "arcade", label: "Arcade", className: "bg-genre-arcade", aliases: ["arcade"] },
  { key: "indie", label: "Indie", className: "bg-genre-indie", aliases: ["indie"] },
  { key: "novela-visual", label: "Novela visual", className: "bg-genre-novela-visual", aliases: ["novela visual", "visual novel"] },
  { key: "cartas", label: "Cartas y tablero", className: "bg-genre-cartas", aliases: ["cartas y tablero", "card & board game"] },
  { key: "aventura-grafica", label: "Aventura gráfica", className: "bg-genre-aventura-grafica", aliases: ["aventura grafica", "point-and-click"] },
  { key: "moba", label: "MOBA", className: "bg-genre-moba", aliases: ["moba"] },
  { key: "preguntas", label: "Preguntas", className: "bg-genre-preguntas", aliases: ["preguntas", "quiz/trivia"] },
  { key: "pinball", label: "Pinball", className: "bg-genre-pinball", aliases: ["pinball"] },
];

const POR_ALIAS = new Map(GENEROS.flatMap((g) => g.aliases.map((a) => [a, g] as const)));
const PALETA = GENEROS.map((g) => g.className);

const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

function desconocido(nombre: string): Genero {
  const key = normalizar(nombre);
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { key: `otro:${key}`, label: nombre.trim(), className: PALETA[h % PALETA.length] ?? "bg-tint" };
}

/** Un nombre de género de TMDB o IGDB → uno o más géneros ("Sci-Fi & Fantasy" → Ciencia ficción y Fantasía) */
function convertir(nombre: string): Genero[] {
  const n = normalizar(nombre);
  const exacto = POR_ALIAS.get(n);
  if (exacto) return [exacto];
  if (n.includes(" & ")) return nombre.split("&").flatMap(convertir);
  return n ? [desconocido(nombre)] : [];
}

/** Géneros de un item, sin repetir y en el orden en que llegan */
export function generos(nombres: string[]): Genero[] {
  const vistos = new Set<string>();
  const out: Genero[] = [];
  for (const g of nombres.flatMap(convertir)) {
    if (vistos.has(g.key)) continue;
    vistos.add(g.key);
    out.push(g);
  }
  return out;
}
