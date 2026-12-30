import { useState, type ReactNode } from "react";
import { Bell, Film, ImagePlus, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Avatar, AvatarStack } from "@/components/ui/Avatar";
import { Banner } from "@/components/ui/Banner";
import { Blob } from "@/components/ui/Blob";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { AddChip, Chip, FilterChip } from "@/components/ui/Chip";
import { Dialog, DialogClose } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/IconButton";
import { Logo } from "@/components/ui/Logo";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Seda, type SedaPose } from "@/components/ui/Seda";
import { Select } from "@/components/ui/Select";
import { Sheet } from "@/components/ui/Sheet";
import { Poster } from "@/components/ui/Poster";
import { GlobalRating, GroupAverage, RatingChip, StarRating } from "@/components/ui/StarRating";
import { StatusPill } from "@/components/ui/StatusPill";
import { Switch } from "@/components/ui/Switch";
import { TextArea } from "@/components/ui/TextArea";
import { TextField } from "@/components/ui/TextField";
import { toast } from "@/components/ui/Toast";
import { Atribucion } from "@/features/catalogo/components/Atribucion";
import { PosterCard } from "@/features/catalogo/components/PosterCard";

// Catálogo de componentes, solo en desarrollo (fase-0 0.2). Imita el mockup EstiloB.
// Los nombres de ejemplo vienen de los mockups.

const POSES: Array<{ pose: SedaPose; name: string; use: string; bg: string }> = [
  { pose: "hola", name: "Hola", use: "Bienvenida, invitaciones", bg: "bg-surface" },
  { pose: "tejiendo", name: "Tejiendo", use: "Al conectar recuerdos, consejos", bg: "bg-pink" },
  { pose: "durmiendo", name: "Durmiendo", use: "Listas vacías", bg: "bg-lilac" },
  { pose: "celebrando", name: "Celebrando", use: "5 estrellas, plan cumplido", bg: "bg-cream" },
  { pose: "sorprendida", name: "Sorprendida", use: "Verificar correo, errores", bg: "bg-blue-tint" },
];

const people = [
  { id: "1", name: "Noa Silva", colorIndex: 0 },
  { id: "2", name: "Vera", colorIndex: 1 },
  { id: "3", name: "Martina Soto", colorIndex: 2 },
  { id: "4", name: "Joaquín", colorIndex: 3 },
  { id: "5", name: "Fran", colorIndex: 4 },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3.5">
      <h2 className="m-0 font-display text-[22px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function DevUi() {
  const [tipo, setTipo] = useState<"movie" | "series" | "anime" | "game">("movie");
  const [vista, setVista] = useState<"mapa" | "lista">("mapa");
  const [aviso, setAviso] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [nota, setNota] = useState<number | null>(4.5);

  return (
    <div className="relative min-h-dvh overflow-hidden bg-sky px-4 py-10 text-navy lg:px-[72px] lg:py-[60px]">
      <Blob tone="pink" width={420} height={360} style={{ right: -120, top: -100 }} />
      <Blob tone="cream" shape={1} width={380} height={340} style={{ left: -100, bottom: -120 }} />

      <div className="relative mx-auto grid max-w-[1780px] gap-14 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] xl:grid-cols-[500px_minmax(0,1fr)_minmax(0,1fr)]">
        {/* Columna 1: marca, medidas y tipografía */}
        <div className="flex flex-col gap-[30px]">
          <div className="flex flex-col gap-3.5">
            <Logo size={72} withName nameSize={66} />
            <h1 className="m-0 font-display text-[32px] leading-[1.15] font-semibold">
              Pastel <em className="font-accent font-normal text-coral">redondito</em>
            </h1>
            <p className="m-0 text-[17px] leading-relaxed text-navy-2">
              Todo blando: esquinas grandes, sin bordes, sombras suaves y mucho aire. Letras redondas y un gusanito que acompaña.
            </p>
          </div>

          <Card padding="lg" className="flex flex-col gap-3">
            <span className="font-display text-lg font-semibold">Medidas</span>
            <dl className="m-0 grid grid-cols-2 gap-x-[18px] gap-y-2 text-[15px]">
              {[
                ["Texto base", "16 px (mín. 13)"],
                ["Botones", "52–56 px, píldora"],
                ["Tarjetas", "radio 28, sombra suave"],
                ["Fotos", "radio 16–20"],
                ["Margen de pantalla", "14–20 px"],
                ["Íconos", "24 px, trazo 2,4"],
              ].map(([k, v]) => (
                <div key={k} className="contents">
                  <dt>{k}</dt>
                  <dd className="m-0 text-ink-soft">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <div className="flex flex-col gap-2.5">
            <span className="font-display text-[34px] leading-[1.1] font-semibold">Fredoka para títulos</span>
            <span className="text-[17px] leading-normal">Nunito para todo el texto: redondeada, muy legible y con pesos de 400 a 800.</span>
            <span className="font-accent text-[32px] leading-[1.1] text-coral italic">una palabra destacada</span>
            <span className="text-sm font-bold text-ink-soft">meta · 14 px 700</span>
            <span className="text-xs font-extrabold tracking-[.08em] text-coral-dark uppercase">badge · feb</span>
          </div>

          <Section title="Avatares">
            <div className="flex flex-wrap items-center gap-3">
              {people.slice(0, 3).map((p) => (
                <Avatar key={p.id} {...p} size={48} />
              ))}
              <Avatar name="Fran" colorIndex={4} size={48} deactivated />
              <AvatarStack people={people} size={38} max={4} />
            </div>
          </Section>
        </div>

        {/* Columna 2: componentes */}
        <div className="flex flex-col gap-[26px]">
          <Section title="Botones">
            <div className="flex flex-wrap items-center gap-3">
              <Button>Guardar recuerdo</Button>
              <Button variant="secondary" icon={<ImagePlus size={20} strokeWidth={2.4} />}>Agregar fotos</Button>
              <Button variant="royal">Unirme</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="md" icon={<Plus size={20} strokeWidth={3} />}>Agregar</Button>
              <Button size="md" loading>Guardar</Button>
              <Button size="md" disabled>Deshabilitado</Button>
              <Button size="sm" variant="danger-soft">Salir del grupo</Button>
              <Button size="sm" variant="danger">Sí, borrar</Button>
              <Button variant="link">Olvidé mi contraseña</Button>
            </div>
            <div className="flex items-center gap-3">
              <IconButton aria-label="Buscar" icon={<Search size={22} strokeWidth={2.4} />} />
              <IconButton aria-label="Editar recuerdo" icon={<Pencil size={22} strokeWidth={2.4} />} />
              <Card padding="sm" className="flex gap-2">
                <IconButton onSurface aria-label="Recordatorios" icon={<Bell size={22} strokeWidth={2.4} />} />
                <Button size="sm" variant="secondary" onSurface>Dentro de tarjeta</Button>
              </Card>
            </div>
          </Section>

          <Section title="Estados y chips">
            <div className="flex flex-wrap gap-2">
              <StatusPill tone="pending">Pendiente</StatusPill>
              <StatusPill tone="in_progress">Viendo</StatusPill>
              <StatusPill tone="done">Visto</StatusPill>
              <StatusPill tone="none">Sin estado</StatusPill>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Chip kind="place">Pucón</Chip>
              <Chip kind="item" icon={<Film size={16} strokeWidth={2.4} />}>Superman</Chip>
              <Chip kind="place" onRemove={() => toast("Quitaste Valparaíso")}>Valparaíso</Chip>
              <AddChip onClick={() => toast("Agregar vínculo")} />
              <FilterChip onClear={() => toast("Filtro quitado")}>Quién: Vera</FilterChip>
            </div>
          </Section>

          <Section title="Notas y pósters">
            <Card padding="lg" className="flex flex-col gap-2.5">
              <div className="flex items-baseline justify-between">
                <span className="font-display text-[19px] font-semibold">Tu nota</span>
                <button type="button" onClick={() => setNota(null)} className="h-9 cursor-pointer bg-transparent text-sm font-extrabold text-royal">
                  Quitar
                </button>
              </div>
              <StarRating value={nota} onChange={setNota} label="Tu nota" />
            </Card>
            <div className="flex flex-wrap items-center gap-1.5">
              <RatingChip name="Noa Silva" colorIndex={0} rating={4.5} />
              <RatingChip name="Vera" colorIndex={1} rating={null} />
              <GroupAverage value={4.3} />
              <GlobalRating value={3.6} />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
              <PosterCard to="/dev/ui" title="Dune: Parte Dos" mediaType="movie" imageUrl={null} status="done" rating={4.5} />
              <PosterCard to="/dev/ui" title="Aftersun" mediaType="movie" imageUrl={null} status={null} rating={5} />
              <PosterCard to="/dev/ui" title="Frieren" mediaType="anime" imageUrl={null} status="in_progress" rating={null} />
              <PosterCard to="/dev/ui" title="Past Lives" mediaType="movie" imageUrl={null} status="pending" rating={4} />
            </div>
            <div className="flex gap-2">
              {["Superman", "Perfect Days", "Celeste", "Amélie", "Hades"].map((t) => (
                <Poster key={t} title={t} src={null} width={84} height={124} className="h-[124px] w-[84px]" />
              ))}
            </div>
            <Atribucion source="tmdb" completa />
          </Section>

          <Section title="Controles">
            <SegmentedControl
              label="Tipo de catálogo"
              role="tablist"
              value={tipo}
              onChange={setTipo}
              segments={[
                { value: "movie", label: "Pelis" },
                { value: "series", label: "Series" },
                { value: "anime", label: "Anime" },
                { value: "game", label: "Juegos" },
              ]}
            />
            <Card className="flex flex-col gap-4">
              <SegmentedControl
                label="Vista"
                onSurface
                value={vista}
                onChange={setVista}
                segments={[{ value: "mapa", label: "Mapa" }, { value: "lista", label: "Lista" }]}
              />
              <Switch
                label="Recordatorios de planes"
                description="Te avisamos antes de cada plan"
                checked={aviso}
                onCheckedChange={setAviso}
              />
            </Card>
          </Section>

          <Section title="Formularios">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Correo" type="email" placeholder="tu@correo.cl" autoComplete="email" />
              <TextField label="Contraseña" type="password" hint="Mínimo 8 caracteres, con una letra y un número" />
              <TextField label="Título" defaultValue="" error="Ponle un título al recuerdo" />
              <TextField label="Código de invitación" code defaultValue="K7MQ-3XPA" />
              <Select
                label="Zona horaria"
                defaultValue="America/Santiago"
                options={[
                  { value: "America/Santiago", label: "Santiago" },
                  { value: "Europe/Madrid", label: "Madrid" },
                  { value: "America/Mexico_City", label: "Ciudad de México" },
                ]}
              />
              <TextField label="Buscar" hideLabel placeholder="Buscar recuerdos" />
            </div>
            <TextArea label="¿Qué pasó?" optional placeholder="Cuéntalo con calma" />
          </Section>
        </div>

        {/* Columna 3: avisos, Seda, diálogos */}
        <div className="flex flex-col gap-[26px]">
          <Section title="Avisos">
            <Banner tone="success">Guardado. Ya lo ven todos en el grupo.</Banner>
            <Banner tone="warning">Este dispositivo no tiene las notificaciones activas.</Banner>
            <Banner tone="error" action={<Button size="sm" variant="secondary" onSurface>Reintentar</Button>}>
              No pudimos cargar el mapa.
            </Banner>
            <div className="flex flex-wrap gap-3">
              <Button size="md" variant="secondary" onClick={() => toast("Recuerdo enviado a la papelera", { action: { label: "Deshacer", onClick: () => toast("Volvió a su lugar.") } })}>
                Mostrar toast
              </Button>
              <Dialog
                title="¿Enviar a la papelera?"
                description="Podrás restaurarlo desde la papelera del grupo."
                alert
                width="sm"
                trigger={<Button size="md" variant="danger-soft" icon={<Trash2 size={20} strokeWidth={2.4} />}>Abrir diálogo</Button>}
                footer={
                  <>
                    <DialogClose asChild>
                      <Button size="md" variant="secondary" onSurface>Cancelar</Button>
                    </DialogClose>
                    <DialogClose asChild>
                      <Button size="md" variant="danger">Enviar a la papelera</Button>
                    </DialogClose>
                  </>
                }
              />
              <Sheet
                open={sheet}
                onOpenChange={setSheet}
                title="Cambiar de grupo"
                trigger={<Button size="md" variant="secondary">Abrir hoja</Button>}
              >
                <div className="flex flex-col gap-2 pb-2">
                  <Button variant="secondary" onSurface onClick={() => setSheet(false)}>Noa y Vera</Button>
                  <Button variant="secondary" onSurface onClick={() => setSheet(false)}>Amigas del colegio</Button>
                </div>
              </Sheet>
            </div>
          </Section>

          <Section title="Seda, la mascota">
            <p className="m-0 text-base leading-[1.55] text-navy-2">
              Un gusanito de seda que teje los hilos entre recuerdos. Aparece en pantallas vacías, invitaciones, consejos y celebraciones. Nunca tapa contenido ni acciones.
            </p>
            <div className="grid grid-cols-2 gap-3.5">
              {POSES.map((p) => (
                <div key={p.pose} className={`flex flex-col items-center gap-2 rounded-card px-3 pt-4 pb-3.5 ${p.bg}`}>
                  <Seda pose={p.pose} size={150} label />
                  <span className="font-display text-base font-semibold">{p.name}</span>
                  <span className="text-center text-[13px] text-navy-2">{p.use}</span>
                </div>
              ))}
            </div>
          </Section>

          <EmptyState
            pose="durmiendo"
            title="Todavía no hay planes"
            action={<Button size="md" icon={<Plus size={20} strokeWidth={3} />}>Nuevo plan</Button>}
          >
            Propongan algo para hacer juntos y les avisamos antes.
          </EmptyState>
        </div>
      </div>
    </div>
  );
}
