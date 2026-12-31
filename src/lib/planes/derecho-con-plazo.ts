/**
 * Derechos de plan aplicados, con aviso y plazo (Experience 2.0, M6 · paso 16 · PR 6; doc 22,
 * H-8). Tres derechos estaban declarados por plan en `PLAN_FEATURES` y el código no los
 * chequeaba: quien no los tenía los usaba igual. Memo decidió el 30-dic que a esa persona se le
 * avisa y se le dan 30 días; después, el candado con el plan que lo incluye.
 *
 * Pura: el servidor la enchufa al plan efectivo (`assertDerechoConPlazo`, feature-gate).
 */
import { PLAN_LABEL, can, planesEnVenta, type Feature, type Plan } from "@/lib/plan";

/**
 * Hasta cuándo sigue funcionando para quien no lo tiene en su plan: 30 días desde que se
 * publica. Se fija el día de la mezcla (el PR lo dice), igual que la fecha de los textos legales.
 */
export const FIN_DEL_PLAZO = "2027-02-01";
export const FIN_DEL_PLAZO_TEXTO = "1 de febrero";

/** Cómo se nombra cada derecho en el aviso, en oración. */
const QUE_ES: Partial<Record<Feature, string>> = {
  receipt_scanner: "Escanear recibos",
  insurance_review: "Leer tus pólizas con la cámara",
  investment_review: "La revisión de tus inversiones",
  advanced_simulator: "El simulador avanzado",
};

export type AccesoConPlazo =
  { tipo: "incluido" } | { tipo: "plazo"; aviso: string } | { tipo: "no"; mensaje: string };

/** El plan más barato a la venta que lo incluye, o null si ninguno. */
export function planQueLoIncluye(feature: Feature, tiersV2: boolean): Plan | null {
  return planesEnVenta(tiersV2).find((p) => can(p, feature)) ?? null;
}

/**
 * Si `plan` puede usar `feature` hoy. Sin plan no hay plazo: el muro ya reemplaza la app y el
 * plazo es para quien paga y lo venía usando. `hoy` en formato `YYYY-MM-DD`.
 */
export function accesoConPlazo(
  plan: Plan,
  feature: Feature,
  hoy: string,
  tiersV2: boolean,
): AccesoConPlazo {
  if (can(plan, feature)) return { tipo: "incluido" };
  const que = QUE_ES[feature] ?? "Esta función";
  const incluye = planQueLoIncluye(feature, tiersV2);
  const enPlan = incluye ? ` es parte del plan ${PLAN_LABEL[incluye]}` : " no está en tu plan";
  if (plan === "ninguno") return { tipo: "no", mensaje: "Tu cuenta no tiene un plan activo." };
  if (hoy < FIN_DEL_PLAZO) {
    return {
      tipo: "plazo",
      aviso: `${que}${enPlan}. Lo podés seguir usando hasta el ${FIN_DEL_PLAZO_TEXTO}.`,
    };
  }
  return { tipo: "no", mensaje: `${que}${enPlan}.` };
}
