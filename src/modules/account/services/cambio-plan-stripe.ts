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
 *  · SUBIR con una bajada programada son dos cambios en Stripe (volver al precio pagado y cobrar la
 *    diferencia). Si el segundo no entra, todo vuelve a como estaba: el precio bajo y la bajada.
 *  · LA MISMA SUBIDA DOS VECES (dos pestañas, doble toque) se cobra una sola vez: ver `huellaDe`.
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
import { createHash, randomUUID } from "node:crypto";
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

/** Metadata de la suscripción: la huella de la última subida que se deshizo. */
const MARCA_DESHECHA = "subida_deshecha";
/** Metadata de la suscripción: la subida que ya volvió al precio pagado y todavía no terminó. */
const MARCA_EN_CURSO = "subida_en_curso";

/**
 * De dónde parte una subida, para las claves de idempotencia de sus cambios en Stripe. Dos pedidos
 * que leyeron la suscripción igual mandan las mismas claves, y Stripe hace cada cambio UNA vez: al
 * segundo le devuelve la respuesta del primero. Volver al precio pagado también lleva clave: si se
 * repitiera después del cobro, le quitaría el plan recién pagado y la diferencia se cobraría otra vez.
 *
 * El precio destino no va en la clave: con el mismo punto de partida y otro destino, Stripe rechaza el
 * segundo cobro. Con dos claves, elegir Max y Pro a la vez cobraba Max y enseguida devolvía la
 * diferencia con Pro, con la cuenta en Max hasta el fin del período.
 *
 * Tiene que cambiar cuando un intento no entra: Stripe recuerda la respuesta 24 h o más, y quien
 * arregló su tarjeta recibiría el rechazo viejo. La cambian el cobro pendiente, la última factura y las
 * marcas: `volverALaBajada`, una bajada o deshacerla siempre las dejan distintas.
 */
function huellaDe(sub: Stripe.Subscription, item: Stripe.SubscriptionItem): string {
  const factura = sub.latest_invoice;
  return createHash("sha256")
    .update(
      JSON.stringify([
        sub.id,
        item.price.id,
        item.current_period_end,
        typeof factura === "string" ? factura : factura?.id,
        sub.pending_update?.expires_at,
        sub.metadata?.[MARCA_DESHECHA],
        sub.metadata?.[MARCA_EN_CURSO],
      ]),
    )
    .digest("hex")
    .slice(0, 32);
}

/** Cierra cualquier subida anterior: la próxima empieza con claves nuevas y sin su bajada. */
function sinSubidasAnteriores(): Record<string, string> {
  // Vacía, Stripe borra la marca.
  return { [MARCA_DESHECHA]: randomUUID(), [MARCA_EN_CURSO]: "" };
}

/**
 * La clave es de otro pedido: sigue en curso (Stripe responde 409) o la usó con otro destino. El
 * resultado lo da ese pedido.
 */
function esDeOtroPedido(err: unknown): boolean {
  const e = err as { statusCode?: unknown; type?: unknown } | null;
  return e?.statusCode === 409 || e?.type === "StripeIdempotencyError";
}

/**
 * ¿Stripe ya tiene un plan más alto que el que la cuenta pagaba al empezar este pedido? Entonces otro
 * pedido cobró una subida en el medio: se aplica y no se cobra nada más. null si no pasó.
 */
async function yaSubioEnOtroPedido(
  sub: Stripe.Subscription,
  planActual: Plan,
  destino: PaidPlan,
): Promise<ResultadoCambio | null> {
  const enStripe = planDeSuscripcion(sub);
  if (!enStripe || !isDowngrade(enStripe, planActual)) return null;
  const nombre = PLAN_LABEL[enStripe];
  const pendiente = await aplicarLoCobrado(sub, nombre);
  if (pendiente) return pendiente;
  return enStripe === destino
    ? { ok: true, message: `Listo: ya tenés ${nombre}.` }
    : { ok: false, message: `Tu plan ya cambió a ${nombre}. Revisalo antes de elegir otro.` };
}

/** La bajada que ya estaba programada cuando la persona pidió subir. */
type Bajada = { plan: Plan; precio: string; cuando: string | null };

/** El valor de `MARCA_EN_CURSO`: de dónde partió la subida y a qué bajada vuelve si no entra. */
function marcaEnCurso(huella: string, pagado: string, bajada: Bajada, fin: number): string {
  return [huella, pagado, bajada.precio, bajada.plan, fin].join("|");
}

/**
 * La subida de otro pedido que está por la mitad: ya volvió al precio pagado y falta el cobro, o falta
 * volver a la bajada. Quien llega ahí sigue ESA subida, con sus claves; con otras, podría cobrar
 * desde el precio bajo justo cuando el otro vuelve atrás. Si ya se cobró o empezó otro período, la
 * marca no dice nada.
 */
function subidaEnCurso(
  sub: Stripe.Subscription,
  item: Stripe.SubscriptionItem,
): { huella: string; precio: string; plan: Plan } | null {
  const [huella, pagado, precio, plan, fin] = (sub.metadata?.[MARCA_EN_CURSO] ?? "").split("|");
  if (!huella || !precio || !plan) return null;
  if (pagado !== item.price.id || fin !== String(item.current_period_end)) return null;
  return { huella, precio, plan: plan as Plan };
}

/**
 * Deja la suscripción con la bajada con la que llegó: su precio, sin prorrateo, y el pendiente en la
 * cuenta. Mandar `items` descarta además el cobro rechazado y anula su factura, aunque el precio sea
 * el mismo (docs.stripe.com/billing/subscriptions/pending-updates): no puede entrar horas después.
 *
 * Lleva clave propia: si dos pedidos vuelven atrás, el más lento no pisa un intento posterior.
 *
 * Devuelve false si Stripe no lo tomó. Si lo que falla es nuestra base alcanza con el log: Stripe ya
 * está bien, y el evento de este mismo cambio vuelve a programar la bajada.
 */
async function volverALaBajada(
  stripe: Stripe,
  userId: string,
  subId: string,
  itemId: string,
  bajada: Bajada,
  huella: string,
): Promise<boolean> {
  try {
    await stripe.subscriptions.update(
      subId,
      {
        items: [{ id: itemId, price: bajada.precio }],
        proration_behavior: "none",
        metadata: { ...sinSubidasAnteriores(), [MARCA_DESHECHA]: huella },
      },
      { idempotencyKey: `subida-deshecha-${huella}` },
    );
  } catch (err) {
    // Con la misma clave en curso, el otro pedido está dejando esto mismo.
    if (!esDeOtroPedido(err)) {
      logger.error("cambio de plan web: la bajada programada se perdió en Stripe", {
        a: bajada.plan,
        message: errorDetail(err),
      });
      return false;
    }
  }
  try {
    const r = await programarBajada(userId, bajada.plan, bajada.cuando);
    if (!r.ok) logger.error("cambio de plan web: falta reprogramar la bajada", { m: r.message });
  } catch (err) {
    logger.error("cambio de plan web: falta reprogramar la bajada", { m: errorDetail(err) });
  }
  return true;
}

const COBRO_RECHAZADO: ResultadoCambio = {
  ok: false,
  message:
    "No pudimos cobrar la diferencia, así que tu plan no cambió. Revisá tu tarjeta en «Facturación» y probá de nuevo.",
};
const NO_SE_PUDO: ResultadoCambio = {
  ok: false,
  message: "No pudimos cambiar tu plan. Intentá de nuevo.",
};

/** Cuántas veces se mira, una por segundo, cómo terminó la subida que está haciendo otro pedido. */
const MIRADAS = 5;

/**
 * La subida la está haciendo otro pedido, o el nuestro, si la red se cortó y Stripe siguió cobrando.
 * Se espera su resultado sin cambiar precios: volver atrás ahora haría que ese cobro parta del precio
 * bajo. Solo si el cobro ya terminó rechazado se vuelve a la bajada, por si nadie más lo hace; la
 * clave es la misma, así que no se repite.
 */
async function resultadoDelOtroPedido(
  input: { userId: string; destino: PaidPlan },
  c: { stripe: Stripe; sub: Stripe.Subscription; item: Stripe.SubscriptionItem },
  planActual: Plan,
  bajada: Bajada | null,
  huella: string,
): Promise<ResultadoCambio> {
  for (let i = 0; i < MIRADAS; i += 1) {
    if (i > 0) await new Promise((seguir) => setTimeout(seguir, 1000));
    let ahora: Stripe.Subscription;
    try {
      ahora = await c.stripe.subscriptions.retrieve(c.sub.id);
    } catch (err) {
      logger.warn("cambio de plan web: no se pudo ver la subida en curso", {
        message: errorDetail(err),
      });
      continue;
    }
    const yaSubio = await yaSubioEnOtroPedido(ahora, planActual, input.destino);
    if (yaSubio) return yaSubio;
    if (!bajada) continue;
    if (ahora.metadata?.[MARCA_DESHECHA] === huella) return NO_SE_PUDO;
    if (ahora.pending_update)
      return (await volverALaBajada(c.stripe, input.userId, c.sub.id, c.item.id, bajada, huella))
        ? COBRO_RECHAZADO
        : bajadaPerdida(bajada);
  }
  logger.warn("cambio de plan web: otra subida en curso", { a: input.destino });
  return {
    ok: false,
    message: "Ya hay un cambio de plan en curso. Revisá tu plan en unos segundos.",
  };
}

/** No se puede decir «tu plan no cambió»: la próxima factura puede salir con el precio alto. */
function bajadaPerdida(bajada: Bajada): ResultadoCambio {
  const nombre = PLAN_LABEL[bajada.plan];
  return {
    ok: false,
    message: `No pudimos hacer el cambio, y tu cambio a ${nombre} puede haber quedado sin programar. Revisá tu plan en unos minutos y, si no aparece, volvé a elegir ${nombre}.`,
  };
}

/** Precio de un plan en el período de la suscripción, con código si a la cuenta le corresponde. */
async function precioPara(userId: string, plan: PaidPlan, periodo: Periodo): Promise<string> {
  return precioDe(plan, periodo, await conCodigoDeReferido(userId, plan));
}

/**
 * Cambia el plan de una suscripción web viva. `planActual` es el plan que la cuenta tiene hoy
 * (el que pagó este período), que puede no coincidir con el precio de la suscripción si hay
 * una bajada programada. `pendiente` es ese cambio, tal como lo tiene la cuenta.
 */
export async function cambiarPlanStripe(input: {
  userId: string;
  subscriptionId: string;
  planActual: Plan;
  destino: PaidPlan;
  periodo?: Periodo;
  pendiente?: { plan: Plan; cuando: string } | null;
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
          metadata: sinSubidasAnteriores(),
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
      // Si había una bajada programada, o una subida a medio hacer, elegir el plan actual la deshace.
      if (item.price.id !== destinoPrecio || subidaEnCurso(sub, item))
        return deshacerBajadaStripe({ ...input, planActual });
      return { ok: true, message: `Ya estás en ${nombre}.` };
    }

    // ── SUBIR ───────────────────────────────────────────────────────────────
    // Con una bajada programada, la suscripción tiene el precio bajo: primero se vuelve al precio
    // del plan pagado, sin prorrateo, para que la diferencia se cobre desde lo que de verdad pagó.
    // Se guarda cómo llegó, para volver ahí si la subida no entra.
    const enCurso = subidaEnCurso(sub, item);
    const deBajada =
      enCurso ??
      (enStripe && isDowngrade(planActual, enStripe)
        ? { plan: enStripe, precio: item.price.id }
        : null);
    const bajada: Bajada | null = deBajada && {
      plan: deBajada.plan,
      precio: deBajada.precio,
      cuando:
        input.pendiente?.plan === deBajada.plan
          ? input.pendiente.cuando
          : aIso(item.current_period_end),
    };

    const huella = enCurso?.huella ?? huellaDe(sub, item);
    let actualizada: Stripe.Subscription;
    let cobrando = false;
    try {
      let pagado: string | null = null;
      if (planActual !== "ninguno") {
        try {
          pagado = await precioPara(input.userId, planActual as PaidPlan, periodo);
          if (item.price.id !== pagado) {
            await stripe.subscriptions.update(
              sub.id,
              {
                items: [{ id: item.id, price: pagado }],
                proration_behavior: "none",
                ...(bajada && {
                  metadata: {
                    [MARCA_EN_CURSO]: marcaEnCurso(huella, pagado, bajada, item.current_period_end),
                  },
                }),
              },
              { idempotencyKey: `subida-base-${huella}` },
            );
          }
        } catch (err) {
          // Un plan anterior sin precio activo (los viejos están archivados) no frena la subida.
          if (!(err instanceof PrecioNoDisponible)) throw err;
        }
      }

      // Se mira cómo está AHORA: la respuesta de arriba puede ser la guardada de otro pedido.
      const antes = await stripe.subscriptions.retrieve(sub.id);
      const yaSubio = await yaSubioEnOtroPedido(antes, planActual, input.destino);
      if (yaSubio) return yaSubio;
      // Desde otro precio que el pagado se cobraría de más.
      if (pagado && antes.items?.data?.[0]?.price.id !== pagado)
        throw new Error("la suscripción no quedó en el precio pagado");

      cobrando = true;
      actualizada = await stripe.subscriptions.update(
        sub.id,
        {
          items: [{ id: item.id, price: destinoPrecio }],
          proration_behavior: "always_invoice",
          payment_behavior: "pending_if_incomplete",
        },
        { idempotencyKey: `subida-cobro-${huella}` },
      );
    } catch (err) {
      // También si seguíamos la de otro y no llegamos a cobrar: el que vuelve atrás es ese.
      if (esDeOtroPedido(err) || (enCurso && !cobrando))
        return await resultadoDelOtroPedido(input, c.ctx, planActual, bajada, huella);
      if (!bajada) {
        // Stripe guarda también los errores que respondió: sin cambiar la huella, cada intento los
        // repetiría un día entero. Si no respondió (la red), la misma clave trae lo que pasó.
        if (cobrando && (err as { statusCode?: unknown } | null)?.statusCode)
          await stripe.subscriptions
            .update(sub.id, { metadata: sinSubidasAnteriores() })
            .catch((e: unknown) =>
              logger.warn("cambio de plan web: el próximo intento puede repetir el error", {
                message: errorDetail(e),
              }),
            );
        throw err;
      }
      logger.error("cambio de plan web: la subida falló con una bajada programada", {
        message: errorDetail(err),
      });
      // Un error de red no dice si Stripe lo hizo. Se mira antes de volver atrás: con
      // `pending_if_incomplete` el precio nuevo solo está puesto si la diferencia se cobró.
      let ahora: Stripe.Subscription;
      try {
        ahora = await stripe.subscriptions.retrieve(sub.id);
      } catch (alLeer) {
        logger.error("cambio de plan web: no se pudo confirmar cómo quedó en Stripe", {
          a: input.destino,
          bajada: bajada.plan,
          message: errorDetail(alLeer),
        });
        return {
          ok: false,
          message:
            "No pudimos confirmar el cambio, y puede que se haya cobrado la diferencia. Revisá tu plan en unos minutos antes de probar de nuevo.",
        };
      }
      const yaSubio = await yaSubioEnOtroPedido(ahora, planActual, input.destino);
      if (yaSubio) return yaSubio;
      return (await volverALaBajada(stripe, input.userId, sub.id, item.id, bajada, huella))
        ? NO_SE_PUDO
        : bajadaPerdida(bajada);
    }

    if (actualizada.pending_update) {
      logger.warn("cambio de plan web: cobro de la diferencia rechazado", { a: input.destino });
      if (bajada && !(await volverALaBajada(stripe, input.userId, sub.id, item.id, bajada, huella)))
        return bajadaPerdida(bajada);
      return COBRO_RECHAZADO;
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

    // Un plan MÁS ALTO que el de la cuenta no es una bajada: es una subida que se cobró y nuestra
    // base no guardó. Volver al precio viejo se la quitaría; se aplica lo pagado.
    const enStripe = planDeSuscripcion(sub);
    if (enStripe && isDowngrade(enStripe, input.planActual)) {
      const nombre = PLAN_LABEL[enStripe];
      return (
        (await aplicarLoCobrado(sub, nombre)) ?? {
          ok: true,
          message: `Listo: ya tenés ${nombre}.`,
        }
      );
    }

    // Si la suscripción tiene otro plan que el de la cuenta, es el de la bajada: se revierte.
    // Una subida a medio hacer se descarta igual: si no, el próximo rechazo repondría esa bajada.
    if (enStripe !== input.planActual || subidaEnCurso(sub, item)) {
      const pagado = await precioPara(input.userId, input.planActual as PaidPlan, periodo);
      await stripe.subscriptions.update(sub.id, {
        items: [{ id: item.id, price: pagado }],
        proration_behavior: "none",
        metadata: sinSubidasAnteriores(),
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
