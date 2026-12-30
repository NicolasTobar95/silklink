// Notas de 0,5 a 5 en pasos de 0,5, con coma decimal ("4,5"). Los promedios llegan con un decimal.
export const formatNota = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));

/** La nota que se muestra: la fuera de escala (10, −10, 4,9) si la hay, si no las estrellas (R-CA-27) */
export const notaMostrada = (rating: number, custom: number | null | undefined) => formatNota(custom ?? rating);
