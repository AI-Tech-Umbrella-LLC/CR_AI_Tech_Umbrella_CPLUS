/**
 * «Tu semana» — de dónde sale cada dato. Solo lectura, con la sesión de la persona (RLS), y solo
 * composición: cada cifra viene del servicio que ya la calcula para otra pantalla.
 *
 *  - el ritmo: «libre para gastar» de los meses que tocan las dos semanas;
 *  - los sobres y cuál va más rápido: la foto del mes de los avisos de ritmo (`getFotoDelMes`);
 *  - los gastos y lo inusual: la ventana de la analítica de Gastos y `anomaliasDeLaVentana`;
 *  - la acción: el plan del motor de acciones.
 *
 * Lo pide la hoja al abrirse, por `/api/tu-semana`: la pantalla de Flujo no hace estas consultas.
 */
import "server-only";

import { withTimeout } from "@/lib/async/with-timeout";
import { tieneCrecimiento } from "@/lib/auth/crecimiento";
import { logger } from "@/lib/logger";
import { getFotoDelMes } from "@/lib/rhythm/rhythm-service";
import { detectarRitmo } from "@/lib/rhythm/spend-pace";
import { userToday } from "@/lib/time/user-time";
import { getActionPlan } from "@/modules/actions/services/actions-service";
import { monthPeriod } from "@/modules/financial-base/engine/period";
import { getCategoryNameMap } from "@/modules/financial-base/services/categories-service";
import { leerLibreDeUnMes } from "@/modules/financial-base/services/free-to-spend-service";
import {
  anomaliasDeLaVentana,
  gastosDeLaVentana,
} from "@/modules/financial-base/services/gasto-analitica-service";

import {
  mesesDe,
  semanasDe,
  tuSemanaV2,
  type AnomaliaDeTuSemana,
  type MesDeTuSemana,
  type Semana,
  type TuSemanaV2,
} from "./tu-semana-v2";

/** La acción es la última tarjeta: si su plan tarda más que esto, la hoja llega sin ella. */
const ESPERA_DEL_PLAN_MS = 9000;

function fallo<T>(fuente: string, siFalla: T) {
  return (err: unknown): T => {
    logger.warn("tu_semana.fuente_no_disponible", { fuente, error: String(err) });
    return siFalla;
  };
}

/** `2026-12` → su periodo. */
const periodoDe = (mes: string) => monthPeriod(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)));

async function leerMes(mes: string): Promise<MesDeTuSemana> {
  const periodo = periodoDe(mes);
  const [lectura, foto] = await Promise.all([
    leerLibreDeUnMes(periodo).catch(fallo("ritmo", null)),
    getFotoDelMes(periodo),
  ]);
  const derivados = new Set(
    (foto?.historico ?? []).filter((h) => h.derivada).map((h) => h.categoryId),
  );
  return {
    libre: lectura?.libre ?? null,
    sobres:
      foto &&
      foto.sobres.map((s) => ({
        id: s.categoryId,
        nombre: s.path,
        presupuesto: s.budget,
        moneda: s.currency,
        peso: s.pesoBudget,
        derivado: derivados.has(s.categoryId),
      })),
  };
}

export async function getTuSemanaV2(): Promise<TuSemanaV2> {
  const hoyISO = await userToday();
  const semanas = semanasDe(hoyISO);
  const enCurso = hoyISO.slice(0, 7);
  const claves = [...new Set([...mesesDe(semanas.pasada), ...mesesDe(semanas.enCurso)])];

  const [meses, ventana, nombres, plan, conCrecimiento, foto] = await Promise.all([
    Promise.all(claves.map(async (mes) => [mes, await leerMes(mes)] as const)),
    // Sin los gastos no hay semana que contar: si esto lanza, falla la hoja y ofrece reintentar.
    gastosDeLaVentana(),
    getCategoryNameMap(),
    withTimeout(getActionPlan().catch(fallo("acciones", null)), ESPERA_DEL_PLAN_MS, null),
    tieneCrecimiento(),
    getFotoDelMes(periodoDe(enCurso)),
  ]);

  // Lo inusual de una semana se lee con lo gastado HASTA su corte: lo que vino después no cuenta.
  const anomaliasDe = (s: Semana): AnomaliaDeTuSemana[] =>
    mesesDe(s).flatMap((mes) =>
      anomaliasDeLaVentana(
        ventana.gastos.filter((g) => g.fecha <= s.corte),
        mes,
      ).map((a) => ({
        ...a,
        mes,
        categoriaNombre: nombres[a.categoriaId] ?? "Sin categoría",
      })),
    );

  // Un sobre que nace de una cuota o de un recurrente se paga entero de una vez: no «va rápido».
  const derivados = new Set(foto?.historico.filter((x) => x.derivada).map((x) => x.categoryId));

  return tuSemanaV2({
    hoyISO,
    moneda: ventana.moneda,
    gastos: ventana.gastos,
    meses: Object.fromEntries(meses),
    senales: foto
      ? detectarRitmo({
          sobres: foto.sobres,
          dia: foto.dia,
          diasDelMes: foto.diasDelMes,
          currency: foto.currency,
        }).filter((x) => !derivados.has(x.categoryId))
      : [],
    anomalias: { pasada: anomaliasDe(semanas.pasada), enCurso: anomaliasDe(semanas.enCurso) },
    plan,
    conCrecimiento,
  });
}
