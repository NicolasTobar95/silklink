import cream from "@/assets/seda/ovillo-cream.webp";
import lilac from "@/assets/seda/ovillo-lilac.webp";
import mint from "@/assets/seda/ovillo-mint.webp";
import pink from "@/assets/seda/ovillo-pink.webp";
import { hash } from "./mapa";

// Recuerdo sin foto (lista y polaroid): un ovillo de color en vez de un ícono gris (propuesta-color-y-seda.md,
// punto 7). El tono sale del id, así que es estable entre renders y entre personas (como nodeRotation).
const TONOS = [
  { bg: "bg-lilac", src: lilac },
  { bg: "bg-pink", src: pink },
  { bg: "bg-cream", src: cream },
  { bg: "bg-mint", src: mint },
] as const;

export const sinFotoTono = (id: string) => TONOS[hash(id) % TONOS.length] ?? TONOS[0];
