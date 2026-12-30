import { useLocation, useNavigate, useParams } from "react-router";
import { Ficha } from "@/features/catalogo/components/Ficha";

// /item/:catalogItemId · Ficha del item a pantalla completa (D2). Volver regresa a donde venía la persona;
// si entró directo por el enlace, a su biblioteca.
export function Item() {
  const { catalogItemId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const volver = () => (location.key === "default" ? navigate("/biblioteca") : navigate(-1));
  return (
    // En escritorio la ficha suele abrirse en el panel de la biblioteca (D5); por enlace directo, centrada
    <main className="min-h-dvh bg-sky">
      <div className="mx-auto w-full max-w-[640px]">
        <Ficha catalogItemId={catalogItemId} variant="page" onClose={() => void volver()} />
      </div>
    </main>
  );
}
