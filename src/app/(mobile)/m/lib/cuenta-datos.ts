/**
 * Cuenta de `/m` v2 — de dónde sale cada dato. Solo lectura y solo composición:
 *
 *  - el nombre, el plan con el que usa la app, la moneda y los avisos: la cuenta
 *    (`getAccountInfo`), la misma que lee la pantalla de siempre;
 *  - el período y si se renueva: el detalle de la suscripción propia (`getDetalleSuscripcion`),
 *    que no dice nada de quien hereda el plan del hogar.
 */
import "server-only";

import { textoDeCancelacion } from "@/lib/billing/subscription-detail-rules";
import { miPermisoIAParaAjustes } from "@/lib/ai/permiso/servicio";
import type { EstadoPermisoIA } from "@/lib/ai/permiso/version";
import { currencySymbol } from "@/lib/format";
import { pushEnabled } from "@/lib/flags";
import { PLAN_LABEL } from "@/lib/plan";
import { getAccountInfo } from "@/modules/account/services/account-service";
import { getDetalleSuscripcion } from "@/modules/account/services/subscription-detail";
import { getUserTimezone } from "@/lib/time/user-time";

import { cuentaV2, type CuentaV2 } from "./cuenta-v2";

export type CuentaDatos = {
  vm: CuentaV2;
  /** El código de la moneda principal, para marcarla en su elección. */
  moneda: string;
  /** Qué avisos están prendidos. `push` no tiene fila propia: lo prende la de este teléfono. */
  avisos: { inApp: boolean; email: boolean; push: boolean };
  /** El aviso de los gastos que llegan del banco. `null` = no se ofrece (bandera apagada). */
  avisoDeGastos: boolean | null;
  /** El permiso para mandar datos a la IA de Google, y lo que dice su fila. */
  ia: { estado: EstadoPermisoIA; nota: string };
};

export async function getCuentaV2(): Promise<CuentaDatos> {
  const cuenta = await getAccountInfo();
  const ia = await miPermisoIAParaAjustes(await getUserTimezone().catch(() => null));
  // Si el detalle no se puede leer, la fila dice el plan sin su período: no se inventa uno.
  const detalle = await getDetalleSuscripcion(cuenta).catch(() => null);
  const avisos = {
    inApp: cuenta.notifications.inApp,
    email: cuenta.notifications.email,
    push: cuenta.notifications.push,
  };

  return {
    moneda: cuenta.currency,
    avisos,
    avisoDeGastos: pushEnabled() ? cuenta.avisoDeGastos : null,
    ia,
    vm: cuentaV2({
      nombre: cuenta.name,
      correo: cuenta.email,
      conPlan: cuenta.planEfectivo !== "ninguno",
      nombreDelPlan: PLAN_LABEL[cuenta.planEfectivo],
      heredado: cuenta.heredadoDe !== null,
      periodo: detalle?.periodo ?? null,
      termina: detalle?.alVencer.tipo === "termina",
      cancelacion: detalle ? `${textoDeCancelacion(detalle.renuevaEl, detalle.origen)}.` : null,
      moneda: { codigo: cuenta.currency, simbolo: currencySymbol(cuenta.currency) },
      avisos,
    }),
  };
}
