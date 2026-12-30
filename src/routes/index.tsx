import { createBrowserRouter, redirect, type RouteObject } from "react-router";
import { isMediaType } from "@/features/catalogo/estados";
import { groupListQuery } from "@/features/catalogo/queries";
import { groupDetailQuery } from "@/features/grupos/queries";
import { mapQuery } from "@/features/mapa/queries";
import { plansQuery } from "@/features/planes/queries";
import { ESQUELETO } from "@/lib/esqueleto";
import { queryClient } from "@/lib/query";
import { requireSessionLoader } from "@/lib/session";
import { NotFound, RouteError } from "./estados";

// Rutas de la SPA (patrones §1.5). Carga diferida para que el primer bundle sea chico.
// Las rutas de la app pasan por requireSessionLoader (GET /api/me): sin sesión → /entrar?next=…

const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [{ path: "/dev/ui", lazy: async () => ({ Component: (await import("./dev/ui")).DevUi }) }]
  : [];

// Mientras llegan la sesión y el código de la primera ruta: el mismo esqueleto de index.html (sin spinners,
// sistema-visual §9). Fuera de las pantallas de la app, el esqueleto está oculto y queda el fondo sky.
const Cargando = () => <div className="min-h-dvh bg-sky" dangerouslySetInnerHTML={{ __html: ESQUELETO }} />;

export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    hydrateFallbackElement: <Cargando />,
    children: [
      // Solo redirige; el componente vacío evita que el router lo marque como ruta sin contenido
      { path: "/", loader: () => redirect("/inicio"), Component: () => null },
      // (app): requieren sesión
      {
        loader: requireSessionLoader,
        // Un error dentro de la app (G): misma pantalla, sin perder el resto del router
        errorElement: <RouteError />,
        children: [
          {
            path: "/inicio",
            lazy: async () => {
              const m = await import("./(app)/inicio");
              return { loader: m.inicioLoader, Component: m.Inicio };
            },
          },
          { path: "/biblioteca", lazy: async () => ({ Component: (await import("./(app)/biblioteca")).Biblioteca }) },
          { path: "/item/:catalogItemId", lazy: async () => ({ Component: (await import("./(app)/item")).Item }) },
          { path: "/ajustes", lazy: async () => ({ Component: (await import("./(app)/ajustes")).AjustesCuenta }) },
          // R-PL-12: solo ADMIN_EMAILS; para el resto la API responde 404 y se ve "No encontramos esta página"
          { path: "/admin/estado", lazy: async () => ({ Component: (await import("./admin/estado")).AdminEstado }) },
          {
            path: "/g/:groupId",
            // El grupo se pide apenas empieza la navegación, en paralelo con /api/me y con el código del layout
            // (Lighthouse, tarea 5.5). groupLoader reutiliza esa misma petición y resuelve "no ser integrante".
            loader: async (args) => {
              void queryClient.prefetchQuery(groupDetailQuery(args.params.groupId ?? ""));
              return (await import("./(app)/g/layout")).groupLoader(args);
            },
            lazy: async () => ({ Component: (await import("./(app)/g/layout")).GroupLayout }),
            children: [
              { index: true, loader: ({ params }) => redirect(`/g/${params.groupId ?? ""}/mapa`), Component: () => null },
              {
                path: "mapa",
                // R-MR-28: los datos del mapa se piden apenas empieza la navegación, en paralelo con /api/me, el
                // grupo y el código de la ruta, y no cuando el componente se monta. No espera: el componente
                // muestra su esqueleto y los errores (no ser integrante) los resuelve el loader del grupo.
                loader: ({ params }) => {
                  void queryClient.prefetchQuery(mapQuery(params.groupId ?? ""));
                  return null;
                },
                lazy: async () => ({ Component: (await import("./(app)/g/mapa")).Mapa }),
              },
              {
                path: "catalogo",
                // Igual que el mapa: la lista del tipo que dice la URL (por defecto, pelis) se pide sin esperar al componente
                loader: ({ params, request }) => {
                  const tipo = new URL(request.url).searchParams.get("tipo");
                  void queryClient.prefetchQuery(groupListQuery(params.groupId ?? "", isMediaType(tipo) ? tipo : "movie"));
                  return null;
                },
                lazy: async () => ({ Component: (await import("./(app)/g/catalogo")).Catalogo }),
              },
              {
                path: "planes",
                loader: ({ params }) => {
                  void queryClient.prefetchQuery(plansQuery(params.groupId ?? ""));
                  return null;
                },
                lazy: async () => ({ Component: (await import("./(app)/g/planes")).Planes }),
              },
              { path: "planes/nuevo", lazy: async () => ({ Component: (await import("./(app)/g/planes")).Planes }) },
              { path: "planes/:planId", lazy: async () => ({ Component: (await import("./(app)/g/planes")).Planes }) },
              { path: "actividad", lazy: async () => ({ Component: (await import("./(app)/g/actividad")).Actividad }) },
              { path: "papelera", lazy: async () => ({ Component: (await import("./(app)/g/papelera")).Papelera }) },
              { path: "ajustes", lazy: async () => ({ Component: (await import("./(app)/g/ajustes")).AjustesGrupo }) },
              { path: "mas", lazy: async () => ({ Component: (await import("./(app)/g/mas")).Mas }) },
            ],
          },
        ],
      },
      // Públicas: con o sin sesión
      { path: "/invitar/:code", lazy: async () => ({ Component: (await import("./invitar")).Invitar }) },
      // F4 (R-PL-08, R-PN-20)
      { path: "/instalar", lazy: async () => ({ Component: (await import("./instalar")).Instalar }) },
      // (auth): públicas
      { path: "/entrar", lazy: async () => ({ Component: (await import("./(auth)/entrar")).Entrar }) },
      { path: "/registro", lazy: async () => ({ Component: (await import("./(auth)/registro")).Registro }) },
      { path: "/recuperar", lazy: async () => ({ Component: (await import("./(auth)/recuperar")).Recuperar }) },
      { path: "/restablecer", lazy: async () => ({ Component: (await import("./(auth)/restablecer")).Restablecer }) },
      {
        path: "/cuenta-desactivada",
        lazy: async () => ({ Component: (await import("./(auth)/cuenta-desactivada")).CuentaDesactivada }),
      },
      { path: "/offline", lazy: async () => ({ Component: (await import("./estados")).Offline }) },
      ...devRoutes,
      { path: "*", Component: NotFound },
    ],
  },
]);
