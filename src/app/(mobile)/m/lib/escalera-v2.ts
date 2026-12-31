/**
 * La escalera de Libertad en v2 (ola 1 del doc 24, aprobada por Memo el 31-dic, artboard
 * `C-Libertad-Escalera`): los tres hitos, de dónde sale el número de seguridad y qué pasa si el
 * retorno no fuera 8 %. Antes solo se veía en la pantalla de siempre (`?administrar=1`).
 *
 * Pura: recibe el reporte del motor y devuelve lo que se dibuja, ya con los montos escritos.
 */
import { avisoPresupuesto } from "@/lib/budget/budget-period";
import type { Hito } from "@/modules/wealth/engine/patrimonio-engine";
import type { PatrimonioServiceResult } from "@/modules/wealth/services/patrimonio-service";

import { mAmount } from "../components/content-kit/tone";

export type EstadoDelHito = "alcanzado" | "en_curso" | "pendiente";
type Clave = "seguridad" | "independencia" | "libertad";

export type HitoV2 = {
  clave: Clave;
  titulo: string;
  nota: string;
  estado: EstadoDelHito;
  /** 0 a 100, entero. */
  avance: number;
  /** El capital del hito, escrito; null cuando todavía no se puede calcular. */
  monto: string | null;
  /** Por qué no hay número, cuando no lo hay. */
  falta: "esenciales" | "estilo" | null;
};

export type EscaleraV2 = {
  hitos: HitoV2[];
  seguridad: {
    total: string;
    aviso: string | null;
    partes: { etiqueta: string; monto: string }[];
    excluidas: { nombre: string; via: string; monto: string }[];
  } | null;
  tasas: { etiqueta: string; monto: string; actual: boolean }[];
};

const RANGO: Record<Hito, number> = { ninguno: 0, seguridad: 1, independencia: 2, libertad: 3 };
const HITOS: { clave: Clave; titulo: string; nota: string }[] = [
  { clave: "seguridad", titulo: "Seguridad", nota: "Tu capital cubre tus gastos esenciales." },
  {
    clave: "independencia",
    titulo: "Independencia",
    nota: "Tu capital sostiene tu vida actual completa.",
  },
  { clave: "libertad", titulo: "Libertad", nota: "Tu capital sostiene la vida que querés vivir." },
];

export function escaleraDe(result: PatrimonioServiceResult): EscaleraV2 {
  const r = result.report;
  const moneda = result.currency;
  const numero = {
    seguridad: r.numeroDeSeguridad,
    independencia: r.numeroDeIndependencia,
    libertad: r.numeroDeLibertad,
  };
  const progreso = {
    seguridad: r.progresoSeguridad,
    independencia: r.progresoIndependencia,
    libertad: r.progresoLibertad,
  };

  const hitos = HITOS.map(({ clave, titulo, nota }): HitoV2 => {
    const estado: EstadoDelHito =
      RANGO[clave] <= RANGO[r.hitoAlcanzado]
        ? "alcanzado"
        : clave === r.siguienteHito
          ? "en_curso"
          : "pendiente";
    const n = numero[clave];
    const falta =
      clave === "seguridad" && r.numeroDeSeguridad <= 0
        ? "esenciales"
        : clave === "libertad" && n == null
          ? "estilo"
          : null;
    return {
      clave,
      titulo,
      nota,
      estado,
      avance: estado === "alcanzado" ? 100 : Math.round(Math.min(1, progreso[clave]) * 100),
      monto: falta ? null : mAmount(n ?? 0, moneda, 10),
      falta,
    };
  });

  const e = result.essentialBreakdown;
  const seguridad =
    r.numeroDeSeguridad > 0 && e
      ? {
          total: mAmount(e.total, moneda, 10),
          aviso: avisoPresupuesto(e.budgetPeriod) ?? null,
          partes: (
            [
              ["Sobres", e.byOrigin.sobres],
              ["Deudas", e.byOrigin.debts],
              ["Ahorros esenciales", e.byOrigin.goals],
              ["Pólizas", e.byOrigin.policies],
            ] as const
          )
            .filter(([, v]) => v > 0)
            .map(([etiqueta, v]) => ({ etiqueta, monto: mAmount(v, moneda, 10) })),
          excluidas: e.excludedPolicies.map((p) => ({
            nombre: `Prima de ${p.policyName}`,
            via: `Excluida: ya la pagás con el ahorro ${p.viaGoalName}`,
            monto: `−${mAmount(p.monthly, moneda, 9)}`,
          })),
        }
      : null;

  const tasas = (["0.04", "0.06", "0.08", "0.10"] as const).map((k) => ({
    etiqueta: `${Math.round(Number(k) * 100)} %`,
    monto: mAmount(r.sensibilidadTasa[k], moneda, 10),
    actual: k === "0.08",
  }));

  return { hitos, seguridad, tasas };
}
