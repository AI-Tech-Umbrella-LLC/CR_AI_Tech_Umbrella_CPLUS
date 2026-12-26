import "server-only";

/**
 * Cambio de plan de quien YA paga por la web: se cambia el precio de SU suscripción de Stripe.
 * Nunca se abre un checkout nuevo — eso crearía una segunda suscripción y un segundo cobro.
 *
 * Las reglas de Memo, ahora también en Stripe y no solo en nuestra base:
 *  · SUBIR entra ya: se cambia el precio y Stripe cobra hoy la diferencia del período
 *    (`always_invoice`). Si el cobro falla, el cambio no se aplica (`pending_if_incomplete`) y la
 *    cuenta sigue en su plan. En prueba gratis no se cobra nada: la prueba sigue.
 *  · BAJAR entra al renovar: se cambia el precio SIN prorrateo (`none`), así que hoy no se cobra
 *    ni se devuelve nada y la próxima factura ya sale con el precio nuevo. El plan de la cuenta
 *    sigue siendo el alto hasta el fin del período (`plan_pending`).
 *  · DESHACER una bajada vuelve a poner el precio del plan actual, también sin prorrateo.
 *
 * Con la suscripción cancelada no se cambia ni se deshace nada acá: Stripe la termina igual. Se
 * manda a reactivarla en Facturación, que es donde se canceló.
 *
 * Mensual ↔ anual no se cambia acá: Stripe reinicia el ciclo al cambiar de intervalo y eso pide
 * otro diseño. La pantalla tampoco lo ofrece; si llega, se rechaza con un mensaje.
 *
 * El precio con código de referido se conserva: sale de la cuenta (`conCodigoDeReferido`), no
 * de la suscripción anterior.
 */
import type Stripe from "stripe";
import {
  getStripe,
  precioDe,
  PrecioNoDisponible,
  planDeSuscripcion,
  periodoDeSuscripcion,
  suscripcionDaAcceso,
  aIso,
} from "@/lib/billing/stripe";
import { bajaProgramada } from "@/lib/billing/baja-programada";
import { textoDeCancelacion } from "@/lib/billing/subscription-detail-rules";
import { logger } from "@/lib/logger";
import { isDowngrade, PLAN_LABEL, type PaidPlan, type Periodo, type Plan } from "@/lib/plan";
import { conCodigoDeReferido } from "@/modules/account/services/checkout-service";
import { manejarSuscripcion } from "@/modules/account/services/stripe-fulfillment";
import { programarBajada, cancelarBajada } from "@/modules/account/services/subscription-service";

import { errorDetail } from "@/lib/errors";
import { formatDateLong } from "@/lib/format";

export type ResultadoCambio = {
  ok: boolean;
  message?: string;
  /**
   * `sin_suscripcion`: la suscripción guardada ya no da acceso. La cuenta quedó sincronizada con
   * Stripe y quien llama puede abrir un checkout normal.
   */
  motivo?: "sin_suscripcion";
};

type Contexto = {
  stripe: Stripe;
  sub: Stripe.Subscription;
  item: Stripe.SubscriptionItem;
  periodo: Periodo;
};

/** La suscripción viva y su único ítem. Si está muerta, sincroniza la cuenta y avisa. */
async function contexto(
  subscriptionId: string,
): Promise<{ ok: true; ctx: Contexto } | { ok: false; r: ResultadoCambio }> {
  const stripe = getStripe();
  if (!stripe)
    return { ok: false, r: { ok: false, message: "El cobro todavía no está habilitado." } };

  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  if (!suscripcionDaAcceso(sub.status)) {
    // Nuestra fila decía que pagaba, pero Stripe no: se pone al día antes de seguir.
    await manejarSuscripcion(sub);
    return { ok: false, r: { ok: false, motivo: "sin_suscripcion" } };
  }
  const item = sub.items?.data?.[0];
  if (!item) return { ok: false, r: { ok: false, message: "No encontramos tu suscripción." } };
  return { ok: true, ctx: { stripe, sub, item, periodo: periodoDeSuscripcion(sub) ?? "mensual" } };
}

/** Si canceló, a dónde ir a reactivar; null si la suscripción sigue. */
function rechazoPorBaja(sub: Stripe.Subscription, para: string): ResultadoCambio | null {
  const baja = bajaProgramada(sub);
  if (!baja) return null;
  return {
    ok: false,
    message: `${textoDeCancelacion(baja.cuando, "stripe")}. ${para} reactivalo en «Facturación y método de pago».`,
  };
}

/**
 * Pone la cuenta al día con una subida que Stripe ya cobró. Si nuestra base falla, devuelve qué
 * decir: el cobro está hecho, así que no se pide intentar de nuevo. Lo aplica el webhook, que
 * reintenta. null si quedó aplicada.
 */
async function aplicarLoCobrado(
  sub: Stripe.Subscription,
  nombre: string,
): Promise<ResultadoCambio | null> {
  try {
    await manejarSuscripcion(sub);
    return null;
  } catch (err) {
    logger.error("cambio de plan web: cobrado, falta aplicarlo", { message: errorDetail(err) });
    return {
      ok: true,
      message: `Listo: tu cambio a ${nombre} quedó hecho. Si todavía no lo ves, esperá unos minutos: se actualiza solo.`,
    };
  }
}

/** Precio de un plan en el período de la suscripción, con código si a la cuenta le corresponde. */
async function precioPara(userId: string, plan: PaidPlan, periodo: Periodo): Promise<string> {
  return precioDe(plan, periodo, await conCodigoDeReferido(userId, plan));
}

/**
 * Cambia el plan de una suscripción web viva. `planActual` es el plan que la cuenta tiene hoy
 * (el que pagó este período), que puede no coincidir con el precio de la suscripción si hay
 * una bajada programada.
 */
export async function cambiarPlanStripe(input: {
  userId: string;
  subscriptionId: string;
  planActual: Plan;
  destino: PaidPlan;
  periodo?: Periodo;
}): Promise<ResultadoCambio> {
  try {
    const c = await contexto(input.subscriptionId);
    if (!c.ok) return c.r;
    const { stripe, sub, item, periodo } = c.ctx;

    const cancelada = rechazoPorBaja(sub, "Para cambiarlo, primero");
    if (cancelada) return cancelada;

    if (input.periodo && input.periodo !== periodo) {
      return {
        ok: false,
        message: "Cambiar entre pago mensual y anual todavía no se puede desde acá. Escribinos.",
      };
    }

    const destinoPrecio = await precioPara(input.userId, input.destino, periodo);
    const nombre = PLAN_LABEL[input.destino];

    // Stripe tiene un plan MÁS ALTO que la cuenta: se cobró una subida y nuestra base no la guardó
    // (una bajada programada lo deja más bajo). Se aplica antes de tocar precios: partir del plan
    // viejo cobraría otra vez lo ya pagado.
    let planActual = input.planActual;
    const enStripe = planDeSuscripcion(sub);
    if (enStripe && isDowngrade(enStripe, planActual)) {
      const pendiente = await aplicarLoCobrado(sub, PLAN_LABEL[enStripe]);
      if (pendiente) return pendiente;
      if (enStripe === input.destino) return { ok: true, message: `Listo: ya tenés ${nombre}.` };
      planActual = enStripe;
    }

    // ── BAJAR (o volver a un plan menor que el pagado) ──────────────────────
    if (isDowngrade(planActual, input.destino)) {
      if (item.price.id !== destinoPrecio) {
        await stripe.subscriptions.update(sub.id, {
          items: [{ id: item.id, price: destinoPrecio }],
          proration_behavior: "none",
        });
      }
      const r = await programarBajada(
        input.userId,
        input.destino,
        aIso(item.current_period_end) ?? undefined,
      );
      if (!r.ok) return { ok: false, message: r.message };
      logger.info("cambio de plan web: bajada programada", { a: input.destino });
      return {
        ok: true,
        message: `Tu plan cambia a ${nombre} el ${formatDateLong(r.cambiaEl!)}. Hasta entonces seguís con lo que pagaste, y desde ese día se cobra el precio nuevo.`,
      };
    }

    // ── MISMO PLAN ──────────────────────────────────────────────────────────
    if (input.destino === planActual) {
      // Si había una bajada programada, elegir el plan actual la deshace.
      if (item.price.id !== destinoPrecio) return deshacerBajadaStripe({ ...input, planActual });
      return { ok: true, message: `Ya estás en ${nombre}.` };
    }

    // ── SUBIR ───────────────────────────────────────────────────────────────
    // Con una bajada programada, la suscripción tiene el precio bajo: primero se vuelve al precio
    // del plan pagado, sin prorrateo, para que la diferencia se cobre desde lo que de verdad pagó.
    if (planActual !== "ninguno") {
      try {
        const pagado = await precioPara(input.userId, planActual as PaidPlan, periodo);
        if (item.price.id !== pagado) {
          await stripe.subscriptions.update(sub.id, {
            items: [{ id: item.id, price: pagado }],
            proration_behavior: "none",
          });
        }
      } catch (err) {
        // Un plan anterior sin precio activo (los viejos están archivados) no frena la subida.
        if (!(err instanceof PrecioNoDisponible)) throw err;
      }
    }

    const actualizada = await stripe.subscriptions.update(sub.id, {
      items: [{ id: item.id, price: destinoPrecio }],
      proration_behavior: "always_invoice",
      payment_behavior: "pending_if_incomplete",
    });

    if (actualizada.pending_update) {
      logger.warn("cambio de plan web: cobro de la diferencia rechazado", { a: input.destino });
      return {
        ok: false,
        message:
          "No pudimos cobrar la diferencia, así que tu plan no cambió. Revisá tu tarjeta en «Facturación» y probá de nuevo.",
      };
    }

    // El webhook hace lo mismo; aplicarlo acá evita que la persona vea el plan viejo al volver.
    const pendiente = await aplicarLoCobrado(actualizada, nombre);
    if (pendiente) return pendiente;
    logger.info("cambio de plan web: subida aplicada", { a: input.destino });
    return {
      ok: true,
      message:
        sub.status === "trialing"
          ? `Listo: ya tenés ${nombre}. Seguís en la prueba gratis; el primer cobro sale con el precio de ${nombre}.`
          : `Listo: ya tenés ${nombre}. Se cobró solo la diferencia de lo que queda de este período.`,
    };
  } catch (err) {
    if (err instanceof PrecioNoDisponible) {
      logger.error("cambio de plan web: precio no disponible", {
        plan: err.plan,
        periodo: err.periodo,
      });
      return {
        ok: false,
        message: "Ese plan no está disponible en este momento. Probá más tarde.",
      };
    }
    logger.error("cambio de plan web falló", { message: err instanceof Error ? err.message : "?" });
    return { ok: false, message: "No pudimos cambiar tu plan. Intentá de nuevo." };
  }
}

/** Se arrepintió de la bajada: Stripe vuelve al precio del plan actual y se borra el pendiente. */
export async function deshacerBajadaStripe(input: {
  userId: string;
  subscriptionId: string;
  planActual: Plan;
}): Promise<ResultadoCambio> {
  try {
    if (input.planActual === "ninguno")
      return { ok: false, message: "No hay un cambio para deshacer." };
    const c = await contexto(input.subscriptionId);
    if (!c.ok) return c.r;
    const { stripe, sub, item, periodo } = c.ctx;

    // Borrar solo nuestro pendiente mentiría: Stripe cancelaría igual en su fecha.
    const cancelada = rechazoPorBaja(sub, "Para seguir con él,");
    if (cancelada) return cancelada;

    // Si la suscripción tiene otro plan que el de la cuenta, es el de la bajada: se revierte.
    const enStripe = planDeSuscripcion(sub);
    if (enStripe !== input.planActual) {
      const pagado = await precioPara(input.userId, input.planActual as PaidPlan, periodo);
      await stripe.subscriptions.update(sub.id, {
        items: [{ id: item.id, price: pagado }],
        proration_behavior: "none",
      });
    }
    const r = await cancelarBajada(input.userId);
    if (!r.ok) return { ok: false, message: "No pudimos deshacer el cambio." };
    logger.info("cambio de plan web: bajada deshecha");
    return { ok: true, message: `Listo: seguís en ${PLAN_LABEL[input.planActual]}.` };
  } catch (err) {
    logger.error("deshacer bajada web falló", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: "No pudimos deshacer el cambio. Intentá de nuevo." };
  }
}
