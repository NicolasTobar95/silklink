import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import * as RDialog from "@radix-ui/react-dialog";
import { ArrowLeft, ImagePlus, X } from "lucide-react";
import type { MediaType } from "@shared/enums";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose } from "@/components/ui/Dialog";
import { FieldError } from "@/components/ui/Field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Seda } from "@/components/ui/Seda";
import { Select, type SelectOption } from "@/components/ui/Select";
import { TextField } from "@/components/ui/TextField";
import { cn } from "@/lib/cn";
import { toUserMessage } from "@/lib/errors";
import { ACCEPT, FotoError } from "@/features/mapa/fotos";
import { destinoFrom, useAddManualItem, type Agregado, type Destino } from "../mutations";
import { prepararPortada } from "../portada";

// D4 · Agregar a mano (R-CA-08, R-CA-09): tipo, portada opcional (2:3, recorte en el navegador), título,
// año opcional y destino (la lista de un grupo o mi biblioteca). Móvil: pantalla completa. Escritorio: diálogo.

const TIPOS: { value: MediaType; label: string }[] = [
  { value: "movie", label: "Peli" },
  { value: "series", label: "Serie" },
  { value: "anime", label: "Anime" },
  { value: "game", label: "Juego" },
];

type Props = {
  /** Opciones de "Agregar a" (destinoOptions) y la elegida al abrir */
  destinos: SelectOption[];
  initialDestino: string;
  initialType: MediaType;
  /** Lo que se buscó en D3, si se llega desde "Agregarlo a mano" */
  initialTitle?: string;
  desktop: boolean;
  onClose: () => void;
  /** Agregado: mostrar ese tipo en el destino */
  onAdded: (mediaType: MediaType, destino: Destino, agregado: Agregado) => void;
};

type Errors = { title?: string; year?: string; cover?: string };

export function ManualItemForm({ destinos, initialDestino, initialType, initialTitle = "", desktop, onClose, onAdded }: Props) {
  const formId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [mediaType, setMediaType] = useState(initialType);
  const [title, setTitle] = useState(initialTitle.slice(0, 120));
  const [destino, setDestino] = useState(initialDestino);
  const [year, setYear] = useState("");
  const [cover, setCover] = useState<{ blob: Blob; url: string } | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const add = useAddManualItem();

  // La vista previa de la portada es un object URL: se libera al cambiarla o al cerrar
  useEffect(
    () => () => {
      if (cover) URL.revokeObjectURL(cover.url);
    },
    [cover],
  );

  async function elegir(file: File | undefined) {
    if (input.current) input.current.value = "";
    if (!file) return;
    setPreparing(true);
    setErrors((e) => ({ ...e, cover: undefined }));
    try {
      const blob = await prepararPortada(file);
      setCover({ blob, url: URL.createObjectURL(blob) });
    } catch (error) {
      setErrors((e) => ({
        ...e,
        cover: error instanceof FotoError && error.code === "muy_pesada" ? "Esa imagen es muy pesada." : "No pudimos leer esa imagen.",
      }));
    } finally {
      setPreparing(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    const clean = title.trim();
    if (!clean) next.title = "Ponle un título";
    const y = year.trim() ? Number(year.trim()) : null;
    if (y !== null && (!Number.isInteger(y) || y < 1870 || y > 2100)) next.year = "Escribe un año entre 1870 y 2100";
    setErrors(next);
    if (next.title || next.year) return;
    const d = destinoFrom(destino);
    add.mutate({ mediaType, title: clean, year: y, cover: cover?.blob ?? null, destino: d }, { onSuccess: (groupItemId) => onAdded(mediaType, d, { groupItemId, title: clean }) });
  }

  const busy = add.isPending;
  const submitLabel = destino === "biblioteca" ? "Agregar a mi biblioteca" : "Agregar a la lista";
  const fields = (
    <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-[24px] bg-cream px-4 py-3.5">
        <Seda pose="hola" size={64} className="shrink-0" />
        <span className="text-[15px] leading-[1.4] font-bold text-navy">No lo encontramos en las bases de datos. Lo creamos con lo que sepas.</span>
      </div>
      {add.error && <Banner tone="error">{toUserMessage(add.error)}</Banner>}
      <SegmentedControl label="Tipo" segments={TIPOS} value={mediaType} onChange={setMediaType} onSurface={desktop} className="grid w-full grid-cols-4" />
      <div className="flex gap-3.5">
        <div className="flex shrink-0 flex-col gap-1.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => input.current?.click()}
              aria-label={cover ? "Cambiar portada" : "Elegir portada (opcional)"}
              aria-busy={preparing || undefined}
              className={cn(
                "flex h-[165px] w-[110px] cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-[22px] text-[13px] font-extrabold text-navy",
                cover ? "bg-tint" : "border-[2.5px] border-dashed border-dash bg-surface",
                desktop && !cover && "bg-sky",
              )}
            >
              {cover ? (
                <img src={cover.url} alt="" className="size-full object-cover" />
              ) : (
                <>
                  <ImagePlus size={26} strokeWidth={2.4} className="text-royal" aria-hidden="true" />
                  {preparing ? "Achicando…" : "Portada"}
                  {!preparing && <span className="font-semibold text-ink-soft">(opcional)</span>}
                </>
              )}
            </button>
            {cover && (
              <button
                type="button"
                aria-label="Quitar portada"
                onClick={() => setCover(null)}
                className="absolute -top-2 -right-2 flex size-11 cursor-pointer items-center justify-center"
              >
                <span className="flex size-8 items-center justify-center rounded-full bg-navy text-white shadow-float">
                  <X size={16} strokeWidth={3} aria-hidden="true" />
                </span>
              </button>
            )}
          </div>
          <FieldError>{errors.cover}</FieldError>
          <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void elegir(e.target.files?.[0])} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <TextField label="Título" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} error={errors.title} onSurface={desktop} autoFocus />
          <TextField
            label="Año"
            optional
            inputMode="numeric"
            placeholder="2024"
            maxLength={4}
            value={year}
            onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))}
            error={errors.year}
            onSurface={desktop}
          />
        </div>
      </div>
      <Select label="Agregar a" value={destino} onValueChange={setDestino} options={destinos} onSurface={desktop} />
    </form>
  );

  if (desktop) {
    return (
      <Dialog
        open
        onOpenChange={(o) => !o && onClose()}
        width="sm"
        title="Agregar a mano"
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary" size="lg" onSurface>
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" form={formId} size="lg" loading={busy} disabled={preparing}>
              {submitLabel}
            </Button>
          </>
        }
      >
        {fields}
      </Dialog>
    );
  }

  return (
    <RDialog.Root open onOpenChange={(o) => !o && onClose()}>
      <RDialog.Portal>
        <RDialog.Content aria-describedby={undefined} className="fixed inset-0 z-50 flex flex-col bg-sky outline-none">
          <header className="grid shrink-0 grid-cols-[64px_1fr_64px] items-center px-1.5 pt-3 pb-1">
            <RDialog.Close aria-label="Volver" className="flex size-[52px] cursor-pointer items-center justify-center justify-self-center rounded-full bg-surface text-navy shadow-card">
              <ArrowLeft size={22} strokeWidth={2.8} aria-hidden="true" />
            </RDialog.Close>
            <RDialog.Title className="m-0 text-center font-display text-[22px] font-semibold text-navy">Agregar a mano</RDialog.Title>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3.5 pb-4">{fields}</div>
          <div className="shrink-0 px-4 pt-3 pb-[calc(18px+env(safe-area-inset-bottom))]">
            <Button type="submit" form={formId} size="lg" loading={busy} disabled={preparing} className="w-full">
              {submitLabel}
            </Button>
          </div>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
