import { leerPropio } from "@/lib/lectura-propia";

/** Las insignias de la barra, como las cuenta el servidor (`insignias-datos.ts`). */
export type Insignias = {
  acciones: number | null;
  porRevisar: number | null;
  metasRiesgo: number | null;
};

const SIN_INSIGNIAS: Insignias = { acciones: null, porRevisar: null, metasRiesgo: null };

let enVuelo: Promise<Insignias> | null = null;

/** Pide las insignias. Navegar con un pedido en vuelo no lanza otro: se espera el mismo. */
export function contarInsignias(): Promise<Insignias> {
  enVuelo ??= leerPropio<Insignias>("/api/insignias")
    .then((i) => i ?? SIN_INSIGNIAS)
    .finally(() => {
      enVuelo = null;
    });
  return enVuelo;
}
