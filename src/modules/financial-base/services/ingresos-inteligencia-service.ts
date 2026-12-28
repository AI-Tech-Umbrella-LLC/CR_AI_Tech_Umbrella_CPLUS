/**
 * Ingresos, leídos — el servicio de solo lectura de la pantalla de Ingresos del rediseño.
 *
 * Dos lecturas para trece meses (el mes en curso y los doce anteriores): los movimientos y las
 * líneas de ingreso del presupuesto. Con eso arma, por fuente, lo esperado y lo recibido de este
 * mes y su historia, y se lo da al motor (`engine/ingresos-inteligencia`).
 *
 * Tres decisiones de frontera:
 *
 *  - **Qué es ingreso**: lo que es `ingreso` y no es capital que vuelve —vender una inversión o
 *    retirar de una meta no es plata nueva—. Es la misma frontera de «libre para gastar».
 *  - **Qué es una fuente a través de los meses**: su plantilla recurrente (`recurringItemId`); si
 *    no tiene, su nombre normalizado. La línea de presupuesto cambia de id cada mes; la fuente no.
 *  - **Lo esperado del mes** pasa por `monthlyPlanned`: una quincena de 800.000 son 1.600.000.
 *
 * Y una regla que salió de correrlo contra datos de verdad: una fuente es **recurrente** si tiene
 * plantilla, si es derivada, o si ya estaba agendada en un mes anterior. Con solo las dos primeras,
 * la cuenta sembrada mostraba los dos salarios como «Sin recurrencia · extraordinario».
 */
import "server-only";
import type { AuthContext } from "@/lib/auth/auth-context";
import { convertCurrency } from "@/lib/fx";
import { getFxRates } from "@/lib/market-data/fx-rates";
import { userCurrentPeriod } from "@/lib/time/user-time";
import { getDisplayCurrency } from "@/modules/financial-base/services/base-service";
import { listIncomeLinesBetween } from "@/modules/financial-base/services/budget-service";
import { listTransactions } from "@/modules/financial-base/services/transaction-service";
import { empezoAMitadDe } from "@/modules/financial-base/services/inicio-de-uso";
import { diaHabitual } from "@/modules/financial-base/engine/fechas-de-compromisos";
import { previousMonthPeriod } from "@/modules/financial-base/engine/period";
import { monthlyPlanned, type Frequency } from "@/modules/financial-base/engine/monthlyize";
import {
  INGRESO,
  leerIngresos,
  type FuenteDeIngreso,
  type InteligenciaDeIngreso,
  type MesDeIngreso,
} from "@/modules/financial-base/engine/ingresos-inteligencia";
import type { BudgetItem, Period } from "@/modules/financial-base/types";

export type IngresosDelMes = InteligenciaDeIngreso & {
  moneda: string;
  mes: string;
  /** El ingreso total de cada mes cerrado de la ventana, del más viejo al más nuevo. */
  meses: { mes: string; total: number }[];
};

/** Meses de historia que se leen, además del mes en curso. */
export const MESES_DE_HISTORIA_DE_INGRESO = 12;

const claveMes = (anio: number, mes: number) => `${anio}-${String(mes).padStart(2, "0")}`;

/** La identidad de una fuente a través de los meses. */
export function claveDeFuente(it: Pick<BudgetItem, "recurringItemId" | "name">): string {
  if (it.recurringItemId) return `plantilla:${it.recurringItemId}`;
  const nombre = it.name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  return `nombre:${nombre}`;
}

export async function getInteligenciaDeIngreso(
  ctx?: AuthContext,
  /** El mes a leer; sin él, el que está en curso. */
  periodoPedido?: Period,
): Promise<IngresosDelMes> {
  const periodo = periodoPedido ?? (await userCurrentPeriod(ctx));
  let desde = periodo;
  for (let i = 0; i < MESES_DE_HISTORIA_DE_INGRESO; i++) desde = previousMonthPeriod(desde);

  const [movimientos, lineas, moneda, tasas] = await Promise.all([
    // Sin capar: la historia por fuente tiene que estar entera.
    listTransactions({ ...periodo, from: desde.from }, { kind: "ingreso" }, undefined, ctx),
    listIncomeLinesBetween(desde, periodo, ctx),
    getDisplayCurrency(ctx),
    getFxRates(),
  ]);
  const convertir = (monto: number, de: string) => convertCurrency(monto, de, moneda, tasas);
  const mes = claveMes(periodo.year, periodo.month);

  // La línea de presupuesto (que es a lo que apunta cada movimiento) → su fuente.
  const fuenteDeLinea = new Map(lineas.map((l) => [l.id, claveDeFuente(l)]));

  // Las fuentes que ya estaban agendadas en algún mes ANTERIOR de la ventana. Una fuente manual
  // sin plantilla que se repite mes a mes ES recurrente aunque nadie la haya marcado así: las
  // cuentas anteriores a las plantillas (y la cuenta demo) tienen el salario escrito de esa forma.
  const agendadasAntes = new Set(
    lineas
      .filter(
        (l) =>
          l.periodYear < periodo.year ||
          (l.periodYear === periodo.year && l.periodMonth < periodo.month),
      )
      .map(claveDeFuente),
  );

  // Las fuentes de ESTE mes, una por clave (dos líneas de la misma plantilla se suman).
  const delMes = new Map<string, FuenteDeIngreso>();
  const agendado = new Map<string, string>();
  for (const l of lineas) {
    if (l.periodYear !== periodo.year || l.periodMonth !== periodo.month) continue;
    const clave = claveDeFuente(l);
    const esperado = convertir(monthlyPlanned(l.amount, l.frequency as Frequency), l.currency);
    // Recurrente: lo dice su plantilla, lo dice su origen (renta, dividendos) o lo dice la
    // historia. Lo que el usuario declaró extraordinario no lo es nunca, se repita o no.
    const recurrente =
      l.incomeType !== "extraordinario" &&
      (Boolean(l.recurringItemId) ||
        (l.sourceKind ?? "manual") !== "manual" ||
        agendadasAntes.has(clave));
    const ya = delMes.get(clave);
    if (ya) {
      ya.esperado += esperado;
      ya.recurrente = ya.recurrente || recurrente;
    } else {
      delMes.set(clave, { clave, nombre: l.name, esperado, real: 0, recurrente });
    }
    // El día agendado, si la fuente tiene uno dentro de este mes.
    if (l.nextDate && l.nextDate >= periodo.from && l.nextDate <= periodo.to)
      agendado.set(clave, l.nextDate);
  }

  const porMes = new Map<string, MesDeIngreso>();
  let sinFuente = 0;
  /** Las fechas en que entró cada fuente en los meses anteriores: de ahí sale la costumbre. */
  const cobrosPrevios = new Map<string, string[]>();
  for (const t of movimientos) {
    if (t.kind !== "ingreso") continue;
    // Capital que vuelve: no es ingreso del mes.
    if (t.linkedKind === "goal" || t.linkedKind === "holding") continue;
    const valor = convertir(t.amount, t.currency);
    const suMes = t.occurredOn.slice(0, 7);
    const clave = t.incomeSourceId ? fuenteDeLinea.get(t.incomeSourceId) : undefined;

    if (suMes === mes) {
      const fuente = clave ? delMes.get(clave) : undefined;
      if (fuente) {
        fuente.real += valor;
        if (!fuente.recibidoEl || t.occurredOn > fuente.recibidoEl)
          fuente.recibidoEl = t.occurredOn;
      } else sinFuente += valor;
      continue;
    }
    if (clave && suMes < mes)
      cobrosPrevios.set(clave, [...(cobrosPrevios.get(clave) ?? []), t.occurredOn]);
    const m = porMes.get(suMes) ?? { mes: suMes, total: 0, porFuente: {} };
    m.total += valor;
    if (clave) m.porFuente[clave] = (m.porFuente[clave] ?? 0) + valor;
    porMes.set(suMes, m);
  }

  // Un mes de la ventana sin ningún ingreso también es un dato (cuenta como cero en la
  // estabilidad), pero solo desde el primer mes en que hubo algo: antes de eso no hay historia,
  // hay cuenta nueva.
  const historia: MesDeIngreso[] = [];
  const primero = [...porMes.keys()].sort()[0];
  for (let p = previousMonthPeriod(periodo), i = 0; i < MESES_DE_HISTORIA_DE_INGRESO; i++) {
    const k = claveMes(p.year, p.month);
    if (primero && k >= primero)
      historia.push(porMes.get(k) ?? { mes: k, total: 0, porFuente: {} });
    p = previousMonthPeriod(p);
  }

  // El mes en que empezó a usar la app, si está incompleto, no entra en la estabilidad. Con menos
  // meses que el mínimo no hay nada que descartar.
  const mesParcial =
    primero &&
    historia.length >= INGRESO.minMesesEstabilidad &&
    (await empezoAMitadDe(primero, ctx))
      ? primero
      : null;

  // Cuándo se espera cada fuente: el día agendado manda; si no, el día en que suele entrar.
  const diasDelMes = Number(periodo.to.slice(8, 10));
  for (const f of delMes.values()) {
    const habitual = diaHabitual(cobrosPrevios.get(f.clave) ?? []);
    f.seEsperaEl =
      agendado.get(f.clave) ??
      (habitual === null
        ? null
        : `${mes}-${String(Math.min(habitual, diasDelMes)).padStart(2, "0")}`);
  }

  return {
    ...leerIngresos({ mes, fuentes: [...delMes.values()], sinFuente, historia, mesParcial }),
    moneda,
    mes,
    meses: historia
      .map((h) => ({ mes: h.mes, total: h.total }))
      .sort((a, b) => a.mes.localeCompare(b.mes)),
  };
}
