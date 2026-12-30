import { useState } from "react";

// Vista de la lista del grupo (T-95): Miniaturas (principal), Detalles (la tarjeta completa) o Lista (tabla).
// Se recuerda en cada dispositivo; localStorage puede no existir (modo privado): entonces vale Miniaturas.

export const VISTAS = ["miniaturas", "detalles", "lista"] as const;
export type Vista = (typeof VISTAS)[number];

const KEY = "silklink:vista-catalogo";

export const isVista = (v: unknown): v is Vista => (VISTAS as readonly unknown[]).includes(v);

export function leerVista(): Vista {
  try {
    const v = localStorage.getItem(KEY);
    return isVista(v) ? v : "miniaturas";
  } catch {
    return "miniaturas";
  }
}

export function useVista(): [Vista, (v: Vista) => void] {
  const [vista, setVista] = useState<Vista>(leerVista);
  const cambiar = (v: Vista) => {
    setVista(v);
    try {
      localStorage.setItem(KEY, v);
    } catch {
      // Sin almacenamiento la vista dura hasta recargar
    }
  };
  return [vista, cambiar];
}
