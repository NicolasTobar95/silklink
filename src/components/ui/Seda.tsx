import bitacora from "@/assets/seda/bitacora.webp";
import caja from "@/assets/seda/caja-recuerdos.webp";
import campana from "@/assets/seda/campana.webp";
import casa from "@/assets/seda/casa.webp";
import celebrando from "@/assets/seda/celebrando.webp";
import celular from "@/assets/seda/celular.webp";
import corazon from "@/assets/seda/corazon.webp";
import despedida from "@/assets/seda/despedida.webp";
import durmiendo from "@/assets/seda/durmiendo.webp";
import enredada from "@/assets/seda/enredada.webp";
import hamaca from "@/assets/seda/hamaca.webp";
import estrellas from "@/assets/seda/estrellas.webp";
import hola from "@/assets/seda/hola.webp";
import lata from "@/assets/seda/lata.webp";
import llave from "@/assets/seda/llave.webp";
import lupa from "@/assets/seda/lupa.webp";
import mochila from "@/assets/seda/mochila.webp";
import ovilloEnCurso from "@/assets/seda/ovillo-en-curso.webp";
import ovilloPendiente from "@/assets/seda/ovillo-pendiente.webp";
import ovilloTerminado from "@/assets/seda/ovillo-terminado.webp";
import papelera from "@/assets/seda/papelera.webp";
import picnic from "@/assets/seda/picnic.webp";
import sobre from "@/assets/seda/sobre.webp";
import sofa from "@/assets/seda/sofa.webp";
import sonadora from "@/assets/seda/sonadora.webp";
import sorprendida from "@/assets/seda/sorprendida.webp";
import tejiendo from "@/assets/seda/tejiendo.webp";
import { cn } from "@/lib/cn";

/**
 * Seda, la mascota (sistema-visual.md §8 y §8.1). Todas son ilustraciones del dueño (T-71, T-72): poses recortadas
 * (fondo transparente, cuadradas) y escenas con fondo, que van en una tarjeta redondeada. WebP de 480–720 px
 * generados desde los originales.
 */
export type SedaPose = "hola" | "tejiendo" | "durmiendo" | "celebrando" | "sorprendida";

export type SedaArte =
  | "bitacora"
  | "caja-recuerdos"
  | "campana"
  | "corazon"
  | "despedida"
  | "enredada"
  | "hamaca"
  | "lata"
  | "llave"
  | "lupa"
  | "mochila"
  | "ovillo-en-curso"
  | "ovillo-pendiente"
  | "ovillo-terminado"
  | "sobre"
  | "sonadora"
  | "casa"
  | "celular"
  | "estrellas"
  | "papelera"
  | "picnic"
  | "sofa";

type Arte = { src: string; w: number; h: number; escena?: boolean; label: string };

const ARTE: Record<SedaPose | SedaArte, Arte> = {
  hola: { src: hola, w: 1, h: 1, label: "Seda saludando" },
  tejiendo: { src: tejiendo, w: 1, h: 1, label: "Seda tejiendo un hilo" },
  durmiendo: { src: durmiendo, w: 1, h: 1, label: "Seda durmiendo" },
  celebrando: { src: celebrando, w: 1, h: 1, label: "Seda celebrando" },
  sorprendida: { src: sorprendida, w: 1, h: 1, label: "Seda sorprendida" },
  bitacora: { src: bitacora, w: 1, h: 1, label: "Seda escribiendo en su diario" },
  campana: { src: campana, w: 1, h: 1, label: "Seda tocando una campana dorada" },
  hamaca: { src: hamaca, w: 1, h: 1, label: "Seda descansando en una hamaca de hilo" },
  mochila: { src: mochila, w: 1, h: 1, label: "Seda lista para salir con su mochila" },
  "caja-recuerdos": { src: caja, w: 1, h: 1, label: "Seda con su caja de recuerdos" },
  corazon: { src: corazon, w: 1, h: 1, label: "Seda dentro de un corazón de hilo" },
  despedida: { src: despedida, w: 1, h: 1, label: "Seda se despide con su maleta" },
  enredada: { src: enredada, w: 1, h: 1, label: "Seda enredada en su hilo" },
  lata: { src: lata, w: 1, h: 1, label: "Seda con un teléfono de lata" },
  llave: { src: llave, w: 1, h: 1, label: "Seda con una llave dorada" },
  lupa: { src: lupa, w: 1, h: 1, label: "Seda buscando con una lupa" },
  "ovillo-en-curso": { src: ovilloEnCurso, w: 1, h: 1, label: "Seda con palomitas y un control sobre su ovillo" },
  "ovillo-pendiente": { src: ovilloPendiente, w: 1, h: 1, label: "Seda con una libreta sobre su ovillo" },
  "ovillo-terminado": { src: ovilloTerminado, w: 1, h: 1, label: "Seda abrazando una estrella sobre su ovillo" },
  sobre: { src: sobre, w: 1, h: 1, label: "Seda con un sobre" },
  sonadora: { src: sonadora, w: 1, h: 1, label: "Seda soñando con pelis y juegos" },
  casa: { src: casa, w: 16, h: 9, escena: true, label: "Seda en la puerta de su casa" },
  celular: { src: celular, w: 4, h: 5, escena: true, label: "Seda saliendo de un celular" },
  estrellas: { src: estrellas, w: 4, h: 5, escena: true, label: "Seda sobre una nube con un hilo de estrellas" },
  papelera: { src: papelera, w: 16, h: 9, escena: true, label: "Seda en una canasta ordenada" },
  picnic: { src: picnic, w: 16, h: 9, escena: true, label: "Seda de picnic junto a un calendario" },
  sofa: { src: sofa, w: 4, h: 3, escena: true, label: "Seda en el sofá con palomitas" },
};

type Props = {
  pose: SedaPose | SedaArte;
  /** Ancho en px: 56 a 200 en las poses (§8), hasta 320 en las escenas. */
  size?: number;
  /** Solo cuando Seda reemplaza un texto. Si no, es decorativa (aria-hidden). */
  label?: string | true;
  className?: string;
  /** Carga la ilustración enseguida (Seda que aparece 1 s, pantalla sin conexión) */
  eager?: boolean;
};

export function Seda({ pose, size = 96, label, className, eager }: Props) {
  const arte = ARTE[pose];
  const width = Math.min(arte.escena ? 320 : 200, Math.max(56, size));
  const height = Math.round((width * arte.h) / arte.w);
  return (
    <img
      src={arte.src}
      alt={label ? (label === true ? arte.label : label) : ""}
      aria-hidden={label ? undefined : true}
      width={width}
      height={height}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      className={cn("inline-block shrink-0 select-none", arte.escena && "rounded-card object-cover shadow-card", className)}
      style={{ width, height }}
    />
  );
}
