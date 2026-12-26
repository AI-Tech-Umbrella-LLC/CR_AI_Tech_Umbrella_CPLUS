"use server";

/**
 * Acciones de la página de suscripción.
 *
 * Ninguna escribe `profiles.plan` a mano: el plan se mueve por el cumplimiento de Stripe
 * (webhook o el resultado de un cambio) o por el cron de cambios vencidos. Acá se abre el
 * checkout (solo para quien NO paga todavía por la web), se cambia el plan de una suscripción
 * que ya existe, se abre el portal y se programa o deshace una bajada.
 */
import { requireUser } from "@/lib/auth/session";
import { getClientEnv } from "@/lib/env";
import { errorDetail } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { crearCheckout, crearPortal } from "@/modules/account/services/checkout-service";
import {
  getEstadoSuscripcion,
  programarBajada,
  cancelarBajada,
} from "@/modules/account/services/subscription-service";
import {
  cambiarPlanStripe,
  deshacerBajadaStripe,
} from "@/modules/account/services/cambio-plan-stripe";
import { esPlanEnVenta, isDowngrade, PLAN_LABEL, type PaidPlan, type Plan } from "@/lib/plan";
import { tiersV2Enabled } from "@/lib/flags";

import { formatDateLong } from "@/lib/format";
export type UrlResult = { ok: boolean; url?: string; message?: string };

function esPlanDePago(v: string): v is PaidPlan {
  return esPlanEnVenta(v, tiersV2Enabled());
}

/**
 * Elegir un plan.
 *  · Quien ya paga por la web: se cambia el precio de SU suscripción (subir entra ya y cobra la
 *    diferencia; bajar entra al renovar). Nunca un checkout nuevo: sería un segundo cobro.
 *  · Quien paga en la tienda: el cambio se hace en la tienda.
 *  · Quien no paga: una bajada se programa (planes heredados o de prueba) y una subida o un
 *    alta abre el checkout.
 */
export async function elegirPlanAction(destino: string): Promise<UrlResult> {
  if (!esPlanDePago(destino)) return { ok: false, message: "Ese plan no existe." };

  const user = await requireUser();
  try {
    return await elegirPlan(user.id, user.email ?? null, destino);
  } catch (err) {
    // La base no respondió: sin saber cómo paga no se abre ningún pago.
    logger.error("elegir plan falló", { message: errorDetail(err) });
    return { ok: false, message: "No pudimos leer tu plan. Probá de nuevo en unos minutos." };
  }
}

async function elegirPlan(
  userId: string,
  email: string | null,
  destino: PaidPlan,
): Promise<UrlResult> {
  const estado = await getEstadoSuscripcion(userId);

  if (estado.origen === "store") {
    return {
      ok: false,
      message: "Tu plan se paga desde la tienda de tu teléfono: el cambio se hace ahí.",
    };
  }

  if (estado.origen === "stripe" && estado.stripeSubscriptionId) {
    const r = await cambiarPlanStripe({
      userId,
      subscriptionId: estado.stripeSubscriptionId,
      planActual: estado.plan,
      destino,
      pendiente:
        estado.planPendiente && estado.cambiaEl
          ? { plan: estado.planPendiente, cuando: estado.cambiaEl }
          : null,
    });
    // Suscripción muerta: la cuenta ya quedó al día y sigue como alguien que no paga.
    if (r.motivo !== "sin_suscripcion") return { ok: r.ok, message: r.message };
    return elegirSinSuscripcion(userId, email, destino);
  }

  return elegirSinSuscripcion(userId, email, destino);
}

async function elegirSinSuscripcion(
  userId: string,
  email: string | null,
  destino: PaidPlan,
): Promise<UrlResult> {
  const estado = await getEstadoSuscripcion(userId);
  if (isDowngrade(estado.plan, destino as Plan)) {
    const r = await programarBajada(userId, destino as Plan);
    return r.ok
      ? {
          ok: true,
          message: `Tu plan cambia a ${PLAN_LABEL[destino]} el ${formatoCorto(r.cambiaEl!)}.`,
        }
      : { ok: false, message: r.message };
  }

  return crearCheckout({
    userId,
    email,
    plan: destino,
    // Ya tuvo prueba si alguna vez se le fijó una fecha de fin.
    yaUsoPrueba: estado.finDePrueba != null,
    baseUrl: getClientEnv().NEXT_PUBLIC_APP_URL,
  });
}

/** Portal de Stripe: tarjeta, facturas y cancelación. */
export async function abrirFacturacionAction(): Promise<UrlResult> {
  const user = await requireUser();
  return crearPortal({ userId: user.id, baseUrl: getClientEnv().NEXT_PUBLIC_APP_URL });
}

/**
 * Se arrepintió de la bajada antes de que entrara. Si paga por la web, Stripe también vuelve al
 * precio de su plan; si no, la próxima factura saldría con el precio de la bajada.
 */
export async function cancelarBajadaAction(): Promise<{ ok: boolean; message?: string }> {
  const user = await requireUser();
  let estado: Awaited<ReturnType<typeof getEstadoSuscripcion>>;
  try {
    estado = await getEstadoSuscripcion(user.id);
  } catch (err) {
    logger.error("deshacer bajada falló", { message: errorDetail(err) });
    return { ok: false, message: "No pudimos deshacer el cambio. Intentá de nuevo." };
  }
  if (estado.origen === "stripe" && estado.stripeSubscriptionId) {
    const r = await deshacerBajadaStripe({
      userId: user.id,
      subscriptionId: estado.stripeSubscriptionId,
      planActual: estado.plan,
    });
    if (r.motivo !== "sin_suscripcion") return { ok: r.ok, message: r.message };
  }
  return cancelarBajada(user.id);
}

function formatoCorto(iso: string): string {
  return formatDateLong(iso);
}
