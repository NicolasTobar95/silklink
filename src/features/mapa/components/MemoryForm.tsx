import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import * as RDialog from "@radix-ui/react-dialog";
import type { DatePrecision } from "@shared/enums";
import { esFechaValida, MAX_FOTOS, normalizarFecha } from "@shared/schemas/mapa";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose } from "@/components/ui/Dialog";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Select } from "@/components/ui/Select";
import { TextArea } from "@/components/ui/TextArea";
import { TextField } from "@/components/ui/TextField";
import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { toUserMessage } from "@/lib/errors";
import { qk } from "@/lib/query";
import { FotoError, prepararFoto, subirFotos, useMemoryPhotos } from "../fotos";
import type { Photo } from "../queries";
import type { MemoryDraft } from "../mutations";
import { LinksEditor } from "./LinkChips";
import { countPhotos, PhotosField, type PhotoSlot } from "./PhotosField";

// C4 · Nuevo / editar recuerdo: pantalla completa en móvil, diálogo en escritorio.
// Fotos (R-MR-13..15): se achican al elegirlas y se suben al guardar, después de crear el recuerdo (necesitan
// su id). Sin fotos que subir o quitar, guardar es optimista y cierra al tiro; con fotos, el formulario queda
// abierto mostrando el avance y, si alguna falla, "Reintentar" (las que subieron ya quedaron).

const PRECISIONES: { value: DatePrecision; label: string }[] = [
  { value: "day", label: "Día exacto" },
  { value: "month", label: "Mes" },
  { value: "year", label: "Año" },
];

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  groupId: string;
  initial: MemoryDraft;
  desktop: boolean;
  /** Pie del diálogo de escritorio al crear: el recuerdo junto al que aparecerá (R-MR-10) */
  anchorFor?: (date: string) => string | null;
  /** Fotos activas del recuerdo (al editar) */
  photos?: Photo[];
  /** Guarda el recuerdo y devuelve su id. keepOpen: el formulario sigue abierto para subir fotos. */
  onSave: (draft: MemoryDraft, opts: { keepOpen: boolean }) => Promise<string>;
  /** Fotos listas: cerrar y mostrar el recuerdo */
  onDone: (memoryId: string) => void;
  /** Aviso arriba del formulario: otra persona modificó este recuerdo (R-MR-22) */
  notice?: ReactNode;
};

type Errors = { title?: string; date?: string };

function validate(d: MemoryDraft): Errors {
  const errors: Errors = {};
  if (!d.title.trim()) errors.title = "Ponle un título";
  if (!d.happenedOn || !esFechaValida(normalizarFecha(d.happenedOn, d.happenedPrecision))) errors.date = "¿Cuándo fue?";
  return errors;
}

export function MemoryForm({ open, onOpenChange, mode, groupId, initial, desktop, anchorFor, photos = [], onSave, onDone, notice }: Props) {
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const formId = useId();
  const set = (patch: Partial<MemoryDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const qc = useQueryClient();
  const [slots, setSlots] = useState<PhotoSlot[]>(() => photos.map((p) => ({ kind: "existing", id: p.id, thumbUrl: p.thumbUrl, removed: false })));
  // Las miniaturas que no son portada llegan después (T-53): se completan al mostrar
  const signed = useMemoryPhotos(groupId, photos);
  const shownSlots = slots.map((s) => (s.kind === "existing" && !s.thumbUrl ? { ...s, thumbUrl: signed.find((p) => p.id === s.id)?.thumbUrl ?? null } : s));
  const [busy, setBusy] = useState(false);
  // Id del recuerdo ya guardado en este formulario: reintentar sube solo las fotos, no crea otro recuerdo
  const [savedId, setSavedId] = useState<string | null>(null);
  const editSlot = (localId: string, patch: Partial<Extract<PhotoSlot, { kind: "new" }>>) =>
    setSlots((all) => all.map((s) => (s.kind === "new" && s.localId === localId ? { ...s, ...patch } : s)));

  // Las vistas previas son object URLs: se liberan al cerrar
  const previews = useRef(new Set<string>());
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  function addFiles(files: File[]) {
    const room = MAX_FOTOS - countPhotos(slots);
    if (files.length > room) toast(toUserMessage("too_many_photos"));
    for (const file of files.slice(0, Math.max(0, room))) {
      const localId = crypto.randomUUID();
      const preview = URL.createObjectURL(file);
      previews.current.add(preview);
      setSlots((all) => [...all, { kind: "new", localId, preview, status: "achicando", progress: 0 }]);
      prepararFoto(file).then(
        (foto) => editSlot(localId, { status: "lista", foto }),
        (error: unknown) =>
          editSlot(localId, {
            status: "invalida",
            problem: error instanceof FotoError && error.code === "muy_pesada" ? "Esa foto es muy pesada" : "No pudimos leer esa imagen.",
          }),
      );
    }
  }

  function removeSlot(slot: PhotoSlot) {
    setSlots((all) =>
      slot.kind === "existing"
        ? all.map((s) => (s.kind === "existing" && s.id === slot.id ? { ...s, removed: true } : s))
        : all.filter((s) => !(s.kind === "new" && s.localId === slot.localId)),
    );
  }

  /** Sube las fotos indicadas al recuerdo; true si subieron todas */
  async function upload(memoryId: string, pending: Extract<PhotoSlot, { kind: "new" }>[]): Promise<boolean> {
    const items = pending.flatMap((s) => (s.foto ? [{ localId: s.localId, foto: s.foto }] : []));
    if (items.length === 0) return true;
    for (const s of items) editSlot(s.localId, { status: "subiendo", progress: 0 });
    let failed: string[];
    try {
      failed = await subirFotos(groupId, memoryId, items, (localId, ratio) => editSlot(localId, { progress: ratio }));
    } catch (error) {
      toast(toUserMessage(error));
      failed = items.map((s) => s.localId);
    }
    for (const s of items) editSlot(s.localId, failed.includes(s.localId) ? { status: "error" } : { status: "subiendo", progress: 1 });
    void qc.invalidateQueries({ queryKey: qk.map(groupId) });
    return failed.length === 0;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found = validate(draft);
    setErrors(found);
    if (found.title || found.date || busy) return;
    const pending = slots.filter((s): s is Extract<PhotoSlot, { kind: "new" }> => s.kind === "new" && (s.status === "lista" || s.status === "error"));
    const removed = slots.filter((s): s is Extract<PhotoSlot, { kind: "existing" }> => s.kind === "existing" && s.removed);
    if (!savedId && pending.length === 0 && removed.length === 0) {
      // El error ya lo avisa la mutación con un toast
      void onSave(draft, { keepOpen: false }).catch(() => undefined);
      return;
    }
    setBusy(true);
    try {
      const id = savedId ?? (await onSave(draft, { keepOpen: true }));
      setSavedId(id);
      // Quitar es borrado suave (R-MR-18)
      await Promise.all(removed.map((s) => api(`/api/g/${encodeURIComponent(groupId)}/fotos/${s.id}`, { method: "PATCH", body: { deleted: true } })));
      setSlots((all) => all.filter((s) => !(s.kind === "existing" && s.removed)));
      if (await upload(id, pending)) onDone(id);
    } catch {
      // La mutación del recuerdo ya avisó
    } finally {
      setBusy(false);
    }
  }

  async function retry(localId: string) {
    const slot = slots.find((s) => s.kind === "new" && s.localId === localId);
    if (!savedId || !slot || slot.kind !== "new" || busy) return;
    setBusy(true);
    const ok = await upload(savedId, [slot]);
    setBusy(false);
    // Si era la última pendiente, listo
    if (ok && !slots.some((s) => s.kind === "new" && s.localId !== localId && s.status === "error")) onDone(savedId);
  }

  const shrinking = slots.some((s) => s.kind === "new" && s.status === "achicando");

  const anchor = mode === "create" && anchorFor && draft.happenedOn ? anchorFor(draft.happenedOn) : null;
  const saveLabel = mode === "create" ? "Guardar recuerdo" : "Guardar cambios";

  const titulo = (
    <TextField
      label="Título"
      value={draft.title}
      maxLength={80}
      onChange={(e) => set({ title: e.target.value })}
      error={errors.title}
      onSurface={desktop}
      autoFocus={mode === "create"}
    />
  );
  const fecha = <FechaFieldset draft={draft} set={set} error={errors.date} onSurface={desktop} />;
  const texto = (
    <TextArea label="¿Qué pasó?" optional value={draft.body} maxLength={5000} onChange={(e) => set({ body: e.target.value })} onSurface={desktop} rows={4} />
  );
  const fotos = <PhotosField slots={shownSlots} desktop={desktop} busy={busy} onAdd={addFiles} onRemove={removeSlot} onRetry={(id) => void retry(id)} />;
  const vinculos = <LinksEditor groupId={groupId} links={draft.links} onChange={(links) => set({ links })} onSurface={desktop} />;

  if (desktop) {
    return (
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        width="lg"
        title={
          mode === "create" ? (
            <>
              ¿Qué vivieron <em className="font-accent font-normal text-coral">hoy</em>?
            </>
          ) : (
            "Editar recuerdo"
          )
        }
        footer={
          <>
            {anchor && (
              <span className="mr-auto self-center text-sm font-semibold text-ink-soft">
                Aparecerá en el mapa junto a <strong className="text-navy">{anchor}</strong>.
              </span>
            )}
            <DialogClose asChild>
              <Button variant="secondary" size="lg" onSurface>
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" form={formId} size="lg" loading={busy} disabled={shrinking}>
              {saveLabel}
            </Button>
          </>
        }
      >
        {notice && <div className="mb-5">{notice}</div>}
        <form id={formId} onSubmit={submit} noValidate className="grid grid-cols-2 gap-7">
          <div className="flex flex-col gap-[18px]">
            {titulo}
            {fecha}
            {texto}
          </div>
          <div className="flex flex-col gap-[18px]">
            {fotos}
            {vinculos}
          </div>
        </form>
      </Dialog>
    );
  }

  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Content className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-sky outline-none">
          <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-sky px-3.5 pt-3.5 pb-2.5">
            <RDialog.Close className="h-11 cursor-pointer rounded-full px-2 text-base font-extrabold text-royal">Cancelar</RDialog.Close>
            <RDialog.Title className="m-0 font-display text-lg font-semibold text-navy">
              {mode === "create" ? "Nuevo recuerdo" : "Editar recuerdo"}
            </RDialog.Title>
            <Button type="submit" form={formId} size="sm" loading={busy} disabled={shrinking}>
              Guardar
            </Button>
          </header>
          <RDialog.Description className="sr-only">{mode === "create" ? "Nuevo recuerdo" : "Editar recuerdo"}</RDialog.Description>
          <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-[18px] px-3.5 pt-2 pb-[calc(24px+env(safe-area-inset-bottom))]">
            {notice}
            {fotos}
            {titulo}
            {fecha}
            {texto}
            {vinculos}
          </form>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

const ANIO_ACTUAL = new Date().getFullYear();
const ANIOS = Array.from({ length: ANIO_ACTUAL + 1 - 1900 + 1 }, (_, i) => String(ANIO_ACTUAL + 1 - i)).map((y) => ({ value: y, label: y }));

/** "¿Cuándo fue?": la precisión cambia el campo (fecha, mes o año) y la fecha se normaliza al instante (R-MR-02) */
type FechaProps = { draft: MemoryDraft; set: (p: Partial<MemoryDraft>) => void; error?: string; onSurface: boolean };

function FechaFieldset({ draft, set, error, onSurface }: FechaProps) {
  const id = useId();
  const errorId = error ? `${id}-error` : undefined;
  const onPrecision = (p: DatePrecision) => set({ happenedPrecision: p, happenedOn: draft.happenedOn ? normalizarFecha(draft.happenedOn, p) : "" });
  const common = {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": errorId,
    className:
      `h-14 w-full rounded-input border-2 ${onSurface ? "bg-sky" : "bg-surface"} px-[18px] text-base font-semibold text-navy outline-none ` +
      (error ? "border-coral-dark" : "border-transparent focus:border-royal"),
  };

  return (
    <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
      <legend className="mb-2 p-0 text-[15px] font-extrabold">¿Cuándo fue?</legend>
      <SegmentedControl label="Precisión de la fecha" segments={PRECISIONES} value={draft.happenedPrecision} onChange={onPrecision} onSurface={onSurface} className="w-full" />
      {draft.happenedPrecision === "year" ? (
        <Select
          label="Año"
          hideLabel
          options={ANIOS}
          value={draft.happenedOn.slice(0, 4) || undefined}
          onValueChange={(y) => set({ happenedOn: `${y}-01-01` })}
          placeholder="Elige el año"
          error={error}
          onSurface={onSurface}
        />
      ) : (
        <>
          <label htmlFor={id} className="sr-only">
            Fecha
          </label>
          {draft.happenedPrecision === "month" ? (
            <input {...common} type="month" min="1900-01" value={draft.happenedOn.slice(0, 7)} onChange={(e) => set({ happenedOn: e.target.value ? `${e.target.value}-01` : "" })} />
          ) : (
            <input {...common} type="date" min="1900-01-01" value={draft.happenedOn} onChange={(e) => set({ happenedOn: e.target.value })} />
          )}
          {error && (
            <p id={errorId} className="m-0 text-sm font-bold text-coral-dark">
              {error}
            </p>
          )}
        </>
      )}
    </fieldset>
  );
}
