/**
 * Los pagos por revisar de `/m` v2 — de dónde sale cada dato. Solo composición, sin consultas: la
 * lectura de pagos y la vista del mes ya las hizo la página, y el sobre sugerido sale del índice
 * que esa vista ya trae (`matchSuggestion`: lo que se usó antes en ese comercio, las reglas y los
 * comercios conocidos).
 */
import "server-only";

import { selectableSobresByFrasco } from "@/modules/financial-base/engine/classify";
import type { loadBaseView } from "@/modules/financial-base/services/base-view";
import type { PagosPorRevisar } from "@/modules/financial-base/services/ingest-proposals-view";
import { matchSuggestion } from "@/modules/financial-base/services/suggestion-service";

import type { SobreAsignable } from "./flujo-transacciones-datos";
import { pagosPorRevisarV2, type PagoPorRevisar, type SobreDelPago } from "./pagos-por-revisar-v2";

type Vista = NonNullable<Awaited<ReturnType<typeof loadBaseView>>>;

export type PagosDeLaPantalla = { pagos: PagoPorRevisar[]; sobres: SobreDelPago[] };

const NINGUNO: PagosDeLaPantalla = { pagos: [], sobres: [] };

/** Los sobres que se le pueden asignar a un movimiento, en el orden único de la app. */
export function sobresAsignables(vista: Vista): SobreAsignable[] {
  return selectableSobresByFrasco(vista.categories).map((s) => ({
    id: s.id,
    nombre: s.sobre,
    frasco: s.frasco,
    para: s.categoryType === "income" ? "ingreso" : s.categoryType === "both" ? "ambos" : "gasto",
  }));
}

export function pagosDeLaPantalla(
  lectura: PagosPorRevisar | null,
  vista: Vista | null,
  hoyISO: string,
): PagosDeLaPantalla {
  if (!lectura || lectura.proposals.length + lectura.sinMonto.length === 0) return NINGUNO;
  const sobres = vista ? sobresAsignables(vista) : [];
  // Los de la casa: los mismos que ofrece el registro de gastos. Los de ingreso son pocos: todos.
  const propios = new Set(vista?.composerTree.flatMap((g) => [g, ...g.children]).map((c) => c.id));
  const deGasto = new Set(sobres.filter((s) => s.para !== "ingreso").map((s) => s.id));
  return {
    pagos: pagosPorRevisarV2(lectura, hoyISO, (comercio) => {
      const id = matchSuggestion(comercio, vista?.suggestions ?? [])?.categoryId;
      return id && deGasto.has(id) ? id : null;
    }),
    sobres: sobres.map((s) => ({ ...s, propio: s.para === "ingreso" || propios.has(s.id) })),
  };
}
