import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Pencil } from "lucide-react";
import type { AvatarUploadResponse } from "@shared/schemas/perfil";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { toUserMessage } from "@/lib/errors";
import { qk, queryClient } from "@/lib/query";
import { MAX_ORIGINAL, MAX_ZOOM, acercar, centrado, limitar, recortar, type Encuadre } from "../recorte";

// Avatar con botón lápiz mostaza (pantallas.md F3). Recorte cuadrado en el navegador, 256×256, y subida
// directa a R2 con URL firmada (R-CG-07, R-PL-13, R-PL-14).
const VISOR = 240;

type Props = { name: string; src: string | null; size: number };

export function CambiarFoto({ name, src, size }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<string | null>(null);

  function elegido(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("Elige una imagen.");
    if (file.size > MAX_ORIGINAL) return toast("Esa imagen pesa más de 25 MB.");
    const nuevo = URL.createObjectURL(file);
    setArchivo((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nuevo;
    });
  }

  function cerrar() {
    if (archivo) URL.revokeObjectURL(archivo);
    setArchivo(null);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="relative shrink-0">
      <Avatar name={name} colorIndex={0} src={src} size={size} />
      <button
        type="button"
        aria-label="Cambiar foto"
        onClick={() => input.current?.click()}
        className="absolute -right-1 -bottom-1 flex size-[34px] items-center justify-center rounded-full border-3 border-white bg-mustard text-navy cursor-pointer"
      >
        <Pencil size={14} strokeWidth={2.8} aria-hidden="true" />
      </button>
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => elegido(e.target.files?.[0])} />
      {/* key: al elegir otra imagen el recorte empieza de cero */}
      {archivo && <Recorte key={archivo} url={archivo} onClose={cerrar} onOtra={() => input.current?.click()} />}
    </div>
  );
}

function Recorte({ url, onClose, onOtra }: { url: string; onClose: () => void; onOtra: () => void }) {
  const img = useRef<HTMLImageElement>(null);
  const [medidas, setMedidas] = useState<{ width: number; height: number; viewport: number } | null>(null);
  const [encuadre, setEncuadre] = useState<Encuadre>({ x: 0, y: 0, zoom: 1 });
  const arrastre = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string>();

  function cargada() {
    const el = img.current;
    if (!el?.naturalWidth) return setError("No pudimos leer esa imagen.");
    const m = { width: el.naturalWidth, height: el.naturalHeight, viewport: VISOR };
    setMedidas(m);
    setEncuadre(centrado(m));
  }

  const mover = (dx: number, dy: number) => medidas && setEncuadre((e) => limitar({ ...e, x: e.x + dx, y: e.y + dy }, medidas));

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    arrastre.current = { px: e.clientX, py: e.clientY, x: encuadre.x, y: encuadre.y };
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const a = arrastre.current;
    if (!a || !medidas) return;
    setEncuadre((prev) => limitar({ ...prev, x: a.x + e.clientX - a.px, y: a.y + e.clientY - a.py }, medidas));
  }
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const paso = e.shiftKey ? 40 : 10;
    const d: Record<string, [number, number]> = { ArrowLeft: [paso, 0], ArrowRight: [-paso, 0], ArrowUp: [0, paso], ArrowDown: [0, -paso] };
    const delta = d[e.key];
    if (!delta) return;
    e.preventDefault();
    mover(...delta);
  }

  async function guardar() {
    if (!img.current || !medidas) return;
    setError(undefined);
    setGuardando(true);
    try {
      const blob = await recortar(img.current, encuadre, VISOR);
      const contentType = blob.type === "image/webp" ? "image/webp" : "image/jpeg";
      const { uploadUrl, key } = await api<AvatarUploadResponse>("/api/subidas/avatar", { method: "POST", body: { contentType, bytes: blob.size } });
      const put = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": contentType }, body: blob });
      if (!put.ok) throw new Error("subida");
      await api("/api/perfil", { method: "PATCH", body: { avatarKey: key } });
      await queryClient.invalidateQueries({ queryKey: qk.me });
      void queryClient.invalidateQueries({ queryKey: ["group"] });
      toast("Foto guardada");
      onClose();
    } catch (err) {
      setError(toUserMessage(err));
    } finally {
      setGuardando(false);
    }
  }

  const s = medidas ? Math.max(VISOR / medidas.width, VISOR / medidas.height) * encuadre.zoom : 1;

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Cambiar foto"
      description="Arrastra la foto para encuadrarla."
      width="sm"
      footer={
        <>
          <DialogClose asChild>
            <Button variant="secondary" size="md" onSurface>
              Cancelar
            </Button>
          </DialogClose>
          <Button size="md" loading={guardando} disabled={!medidas} onClick={guardar}>
            Guardar foto
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4">
        <div
          role="group"
          aria-label="Encuadre de la foto. Usa las flechas para moverla."
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => (arrastre.current = null)}
          onPointerCancel={() => (arrastre.current = null)}
          onKeyDown={onKeyDown}
          style={{ width: VISOR, height: VISOR }}
          className="relative touch-none overflow-hidden rounded-full bg-sky cursor-grab select-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-royal active:cursor-grabbing"
        >
          <img
            ref={img}
            src={url}
            alt=""
            draggable={false}
            onLoad={cargada}
            onError={() => setError("No pudimos leer esa imagen.")}
            style={medidas ? { width: medidas.width * s, height: medidas.height * s, transform: `translate(${encuadre.x}px, ${encuadre.y}px)` } : { opacity: 0 }}
            className="absolute top-0 left-0 max-w-none origin-top-left"
          />
        </div>
        <label className="flex w-full max-w-[280px] flex-col gap-1.5 text-sm font-extrabold">
          Acercar
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={encuadre.zoom}
            disabled={!medidas}
            onChange={(e) => medidas && setEncuadre((prev) => acercar(prev, Number(e.target.value), medidas))}
            className="h-11 w-full accent-royal"
          />
        </label>
        <Button variant="link" size="sm" onClick={onOtra}>
          Elegir otra
        </Button>
        {error && (
          <p role="alert" className="m-0 font-bold text-coral-dark">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
