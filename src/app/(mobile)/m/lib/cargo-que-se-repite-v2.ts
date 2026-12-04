/**
 * Flujo · Recurrentes de `/m` v2 — la tarjeta «Un cargo se repite · Sumar» del mockup
 * `Flujo-Recurrentes.dc.html`, y la lista de lo que ya se sumó. Puro: el componente
 * (`cargo-que-se-repite-v2.tsx`) no decide un texto.
 *
 * Los cargos llegan del detector de siempre (`getCargosRepetidos`), ya ordenados por monto. Solo se
 * propone uno con sobre: sin sobre, el cargo sumado nunca se reconocería pagado.
 */

const ORDINALES = [
  "",
  "primer",
  "segundo",
  "tercer",
  "cuarto",
  "quinto",
  "sexto",
  "séptimo",
  "octavo",
  "noveno",
  "décimo",
  "undécimo",
] as const;

/** «tercer mes seguido», «12 meses seguidos». */
export function mesesSeguidosALaVista(meses: number): string {
  const ordinal = ORDINALES[meses];
  return ordinal ? `${ordinal} mes seguido` : `${meses} meses seguidos`;
}

export type CargoQueSeRepiteV2 = {
  /** Con qué se pide sumarlo: la clave del comercio. */
  clave: string;
  /** «Un cargo de ₡6.900 se repite». */
  titulo: string;
  /** «Netflix · tercer mes seguido. ¿Lo sumamos?». */
  nota: string;
  /** Lo que anuncia el botón «Sumar» a quien no ve la tarjeta. */
  etiqueta: string;
};

export function cargoQueSeRepiteV2(
  cargos: readonly {
    clave: string;
    nombre: string;
    monto: number;
    mesesSeguidos: number;
    categoriaId: string | null;
  }[],
  fmt: (n: number) => string,
): CargoQueSeRepiteV2 | null {
  const c = cargos.find((x) => x.categoriaId);
  if (!c) return null;
  const nombre = c.nombre.trim();
  const seguidos = mesesSeguidosALaVista(c.mesesSeguidos);
  const cuando = nombre
    ? `${nombre} · ${seguidos}`
    : seguidos.charAt(0).toUpperCase() + seguidos.slice(1);
  return {
    clave: c.clave,
    titulo: `Un cargo de ${fmt(c.monto)} se repite`,
    nota: `${cuando}. ¿Lo sumamos?`,
    etiqueta: nombre ? `Sumar ${nombre} a tus recurrentes` : "Sumar este cargo a tus recurrentes",
  };
}

/** Los cargos ya sumados, para poder quitarlos: el nombre y cuánto al mes, en su moneda. */
export function sumadosALaVista(
  sumados: readonly { id: string; nombre: string; monto: number; moneda: string }[],
  fmt: (n: number, moneda: string) => string,
): { id: string; nombre: string; detalle: string }[] {
  return sumados.map((s) => ({
    id: s.id,
    nombre: s.nombre.trim() || "Cargo recurrente",
    detalle: `${fmt(s.monto, s.moneda)} al mes`,
  }));
}
