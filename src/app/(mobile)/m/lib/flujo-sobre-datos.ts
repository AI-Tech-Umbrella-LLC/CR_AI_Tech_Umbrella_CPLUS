/**
 * Flujo · Sobre de `/m` v2 — de dónde sale cada dato. Solo composición:
 *
 *  - el presupuesto y lo gastado del sobre: el frasco (`getExpenseJarsAsOf`), el mismo número de
 *    la lista de Gastos;
 *  - sus movimientos, día a día: los gastos de la ventana de la analítica;
 *  - lo inusual: `anomaliasDeLaVentana`, la misma regla de «Lo que se salió de lo normal»;
 *  - «Dónde más»: `agregarComercios`, el mismo agregado de «A quién le pagaste».
 */
import "server-only";

import { userToday } from "@/lib/time/user-time";
import { agregarComercios } from "@/modules/financial-base/engine/comercios";
import type { loadBaseView } from "@/modules/financial-base/services/base-view";
import { getExpenseJarsAsOf } from "@/modules/financial-base/services/expense-jars-service";
import {
  anomaliasDeLaVentana,
  gastosDeLaVentana,
} from "@/modules/financial-base/services/gasto-analitica-service";

import type { AjusteDelSobre, SobreAjustable } from "./ajuste-de-sobre";
import { COMERCIOS_DEL_SOBRE, flujoSobreV2, type FlujoSobreV2 } from "./flujo-sobre-v2";

type Vista = NonNullable<Awaited<ReturnType<typeof loadBaseView>>>;

/** El nombre de una categoría, buscado en el árbol de la vista (grupo → sobre). */
function nombreDeCategoria(vista: Vista, id: string): string | null {
  for (const grupo of vista.tree) {
    if (grupo.id === id) return grupo.name;
    const hoja = grupo.children.find((c) => c.id === id);
    if (hoja) return hoja.name;
  }
  return null;
}

/**
 * `null` si el sobre no existe (un enlace viejo, una categoría borrada). `ajuste` es lo que la hoja
 * necesita para cambiarle el límite o mover plata desde otro sobre: los sobres de gasto del mes en
 * su moneda propia; `null` si la categoría no es un sobre de gasto (no tiene límite que tocar).
 */
export async function getFlujoSobreV2(
  id: string,
  vista: Vista,
  fmt: (n: number) => string,
): Promise<(FlujoSobreV2 & { ajuste: AjusteDelSobre | null }) | null> {
  const hoyISO = await userToday();
  const mes = hoyISO.slice(0, 7);
  const [frascos, ventana] = await Promise.all([
    getExpenseJarsAsOf({
      tree: vista.tree,
      period: vista.period,
      asOf: hoyISO,
      currency: vista.currency,
    }),
    gastosDeLaVentana(),
  ]);

  const sobres = frascos.flatMap((f) => (f.kind === "normal" ? f.envelopes : []));
  const sobre = sobres.find((s) => s.id === id);
  const ajustable = (s: (typeof sobres)[number]): SobreAjustable => ({
    id: s.id,
    nombre: s.name,
    presupuesto: s.nativeBudget,
    gastado: s.nativeSpent,
    moneda: s.currency,
  });
  const delSobre = ventana.gastos.filter((g) => g.categoriaId === id);
  const delMes = delSobre.filter((g) => g.fecha.slice(0, 7) === mes);
  const nombre = sobre?.name ?? nombreDeCategoria(vista, id);
  // Ni es un sobre ni una categoría con nombre: no hay nada que mostrar.
  if (!nombre) return null;

  const inusual = anomaliasDeLaVentana(ventana.gastos, mes).find(
    (a) => a.tipo === "movimiento" && a.categoriaId === id,
  );
  const comercios = agregarComercios(
    delMes.map((g) => ({ comercio: g.comercio ?? null, valor: g.valor, fecha: g.fecha })),
    { limite: COMERCIOS_DEL_SOBRE },
  );

  const vm = flujoSobreV2(
    {
      nombre,
      presupuesto: sobre?.budget ?? 0,
      gastado: sobre?.spent ?? delMes.reduce((s, g) => s + Math.max(0, g.valor), 0),
      hoy: Number(hoyISO.slice(8, 10)),
      diasDelMes: Number(vista.period.to.slice(8, 10)),
      movimientos: delMes,
      inusual:
        inusual && inusual.tipo === "movimiento"
          ? {
              fecha: inusual.fecha,
              valor: inusual.valor,
              veces: inusual.veces,
              comercio: inusual.comercio,
            }
          : null,
      comercios: comercios.comercios,
    },
    fmt,
  );
  return {
    ...vm,
    ajuste: sobre
      ? {
          sobre: ajustable(sobre),
          otros: sobres.filter((s) => s.id !== id).map(ajustable),
          periodo: { mes: vista.period.month, anio: vista.period.year },
        }
      : null,
  };
}
