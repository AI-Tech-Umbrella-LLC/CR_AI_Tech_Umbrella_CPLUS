/**
 * Una parte de un total (0…1), escrita para leerse: `42 %`, `6,4 %`, `0,4 %`, `< 0,1 %`.
 *
 * Existe para que algo chico no se lea «0 %» si gastó algo: redondear a entero convierte un sobre
 * de ₡800 en «0 %», que es decir que no existe.
 */
export function parteLegible(parte: number): string {
  const pct = parte * 100;
  if (pct >= 10) return `${Math.round(pct)} %`;
  if (pct >= 0.1) return `${pct.toFixed(1).replace(".", ",")} %`;
  return pct > 0 ? "< 0,1 %" : "0 %";
}
