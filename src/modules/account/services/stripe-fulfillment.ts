import "server-only";

/**
 * CUMPLIMIENTO de una suscripción de Stripe: de un objeto `Subscription` al
 * estado de la cuenta. Es la ÚNICA función que cambia `profiles.plan` a partir
 * de Stripe, y la llaman DOS caminos:
 *
 *  · el webhook (`checkout.session.completed`, `customer.subscription.*`), que
 *    es la fuente de verdad que Stripe exige para suscripciones, y
 *  · la página de bienvenida al volver del checkout, con el `session_id` en la
 *    URL — porque Stripe no garantiza que el webhook llegue antes que la persona
 *    («You can't rely on triggering fulfillment only from your checkout landing
 *    page… Automatic fulfillment with webhooks is required if you sell
 *    subscriptions», docs.stripe.com/checkout/fulfillment).
 *
 * Por eso vive acá y no dentro de la ruta del webhook: las dos puertas tienen
 * que ejecutar exactamente el mismo código. Es IDEMPOTENTE por construcción —
 * escribe el estado que Stripe dice que hay, no acumula—, así que llamarla dos
 * veces (o a la vez) con la misma suscripción deja el mismo resultado.
 *
 * Las reglas que implementa:
 *  · Alta o subida de plan → se aplica de una.
 *  · Cancelación (`bajaProgramada`) → NO se corta hoy: se programa la bajada a `ninguno` para
 *    la fecha que dice Stripe. Si la persona reactiva, el evento llega sin baja y el pendiente
 *    se borra.
 *  · Cambio a un plan menor → misma historia: se programa, no se aplica.
 *  · Suscripción muerta → se aplica `ninguno` y con eso corre la orfandad.
 *  · Salvo que la cuenta tenga una suscripción viva en la tienda
 *    (`store_subscription_active`): entonces el plan lo da App Store / Google Play y Stripe
 *    no la baja a `ninguno` ni hoy ni programado; cuando Stripe termina queda el plan de la
 *    tienda. Con las dos vivas, el plan es el MAYOR de los dos. Espejo del «doble canal» de
 *    `store-fulfillment.ts`.
 *  · Una suscripción muerta que no es la guardada en la cuenta no toca nada: es un evento viejo
 *    (o reintentado) de una anterior.
 *
 * Si la base falla, TIRA: el webhook responde error y Stripe reintenta. Seguir de largo dejaba la
 * cuenta a medias con el evento dado por bueno.
 *
 * Si un evento no se puede mapear a un plan nuestro, NO se toca la cuenta:
 * dejarla como está es mejor que degradarla por un evento que no entendimos.
 */
import type Stripe from "stripe";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { logger } from "@/lib/logger";
import { getStripe, planDeSuscripcion, suscripcionDaAcceso, aIso } from "@/lib/billing/stripe";
import { bajaProgramada } from "@/lib/billing/baja-programada";
import { planMayor, subirAlDeLaTienda } from "@/lib/billing/plan-entre-canales";
import { planDeProducto } from "@/lib/billing/store-products";
import { pendienteEsDeLaTienda } from "@/lib/billing/subscription-source";
import { AppError, errorDetail } from "@/lib/errors";
import { aplicarPlan } from "@/modules/account/services/subscription-service";
import { isDowngrade, type Plan } from "@/lib/plan";
import { enviarBienvenidaUnaVez } from "@/modules/account/services/correo-bienvenida";

/** Un error de la base corta el cumplimiento, con el paso en el log. */
function exigir(error: { message: string } | null | undefined, paso: string): void {
  if (error)
    throw new AppError("INTERNAL", undefined, `suscripción de Stripe, ${paso}: ${error.message}`);
}

/** `aplicarPlan` avisa con `ok: false`; acá también tiene que cortar. */
async function aplicar(...args: Parameters<typeof aplicarPlan>): Promise<void> {
  const r = await aplicarPlan(...args);
  if (!r.ok) throw new AppError("INTERNAL", undefined, "suscripción de Stripe, aplicar el plan");
}

/** Del cliente de Stripe a nuestro usuario. Primero la metadata, después la tabla. */
async function usuarioDe(sub: Stripe.Subscription): Promise<string | null> {
  const porMeta = sub.metadata?.userId;
  if (porMeta) return porMeta;

  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
  if (!customer) return null;

  const { data, error } = await createServiceRoleClient()
    .from("profiles")
    .select("id")
    .eq("stripe_customer_id", customer)
    .maybeSingle();
  exigir(error, "buscar la cuenta");
  return (data?.id as string | undefined) ?? null;
}

/**
 * ¿La bajada a `plan` ya estaba programada y le llegó la hora? Llegó si la fecha pasó o si el
 * período que acaba de empezar arranca en (o después de) esa fecha. Exportada para probarla.
 */
export function bajadaVencida(
  fila: { plan_pending?: unknown; plan_effective_at?: unknown } | null | undefined,
  plan: Plan,
  inicioPeriodo: number | null | undefined,
  ahora: number = Date.now(),
): boolean {
  if (!fila || fila.plan_pending !== plan || typeof fila.plan_effective_at !== "string")
    return false;
  const cuando = Date.parse(fila.plan_effective_at);
  if (!Number.isFinite(cuando)) return false;
  // Un minuto de holgura: Stripe y nosotros redondeamos el corte a segundos distintos.
  return cuando <= ahora || (inicioPeriodo != null && cuando <= inicioPeriodo * 1000 + 60_000);
}

export async function manejarSuscripcion(sub: Stripe.Subscription): Promise<void> {
  const userId = await usuarioDe(sub);
  if (!userId) {
    logger.warn("webhook stripe: suscripción sin usuario", { sub: sub.id });
    return;
  }

  const db = createServiceRoleClient();
  const item = sub.items?.data?.[0];
  const finPeriodo = aIso(item?.current_period_end);
  const finPrueba = aIso(sub.trial_end);

  const plan = planDeSuscripcion(sub);
  const viva = suscripcionDaAcceso(sub.status);

  const { data: actual, error: errorLectura } = await db
    .from("profiles")
    .select(
      "plan, plan_pending, plan_effective_at, stripe_subscription_id, store_subscription_active, store_product_id, store_product_pending, store_period_end",
    )
    .eq("id", userId)
    .maybeSingle();
  exigir(errorLectura, "leer la cuenta");
  const anterior = ((actual?.plan as Plan | undefined) ?? "ninguno") as Plan;
  const pagaEnTienda = actual?.store_subscription_active === true;
  const deTienda = pagaEnTienda ? planDeProducto(actual.store_product_id) : null;
  // El que cuenta para comparar. Si la tienda venció y su aviso no llegó, puede conservar el plan que
  // la cuenta ya tiene (el período de gracia), pero no devolvérselo.
  const vencida = !!actual?.store_period_end && Date.parse(actual.store_period_end) <= Date.now();
  const enCurso = vencida && deTienda !== anterior ? null : deTienda;

  // Murió una suscripción que ya no es la de la cuenta: la persona tiene otra.
  if (!viva && actual?.stripe_subscription_id && actual.stripe_subscription_id !== sub.id) {
    logger.info("webhook stripe: terminó una suscripción anterior, no se toca la cuenta", {
      estado: sub.status,
    });
    return;
  }

  // El id de la suscripción y las fechas se guardan siempre: son el reloj del
  // que depende la bajada programada.
  const { error: errorFechas } = await db
    .from("profiles")
    .update({
      stripe_subscription_id: sub.id,
      period_end: finPeriodo,
      trial_ends_at: finPrueba,
    })
    .eq("id", userId);
  exigir(errorFechas, "guardar las fechas");

  /** Con la tienda activa y Stripe terminando, lo que Stripe dejó pendiente ya no va a pasar. */
  const borrarPendienteDeStripe = async () => {
    if (!actual?.plan_pending || pendienteEsDeLaTienda(actual)) return;
    const { error } = await db
      .from("profiles")
      .update({ plan_pending: null, plan_effective_at: null })
      .eq("id", userId);
    exigir(error, "borrar el cambio pendiente");
  };

  /**
   * Stripe termina, y para cuando termine la tienda habíamos dejado el plan de Stripe (ver «Bajada de
   * plan»): vuelve lo que la tienda tenía pedido, que es bajar o quedarse sin plan.
   */
  const devolverPendienteDeTienda = async () => {
    if (!plan || actual?.plan_pending !== plan || !pendienteEsDeLaTienda(actual)) return;
    const pedido = planDeProducto(actual.store_product_pending) ?? "ninguno";
    if (pedido === plan) return;
    const { error } = await db.from("profiles").update({ plan_pending: pedido }).eq("id", userId);
    exigir(error, "devolver lo pendiente de la tienda");
  };

  // Suscripción muerta: sin plan, y con eso corre la orfandad.
  if (!viva) {
    if (pagaEnTienda) {
      await devolverPendienteDeTienda();
      // Desde hoy el plan es el que paga en la tienda. Lo pendiente de Stripe se va con él; una
      // baja o bajada pedida en la tienda sigue en pie.
      if (deTienda) {
        await aplicar(userId, deTienda, { conservarPendiente: pendienteEsDeLaTienda(actual) });
      } else {
        await borrarPendienteDeStripe();
      }
      logger.info("webhook stripe: suscripción muerta, el plan lo da la tienda", {
        estado: sub.status,
        plan: deTienda ?? anterior,
      });
      return;
    }
    await aplicar(userId, "ninguno", { periodEnd: finPeriodo, trialEndsAt: finPrueba });
    logger.info("webhook stripe: cuenta sin plan", { estado: sub.status });
    return;
  }

  if (!plan) {
    logger.warn("webhook stripe: precio sin plan reconocible", { sub: sub.id });
    return;
  }

  // Cancelación pedida: sigue siendo del plan que pagó hasta que venza.
  const baja = bajaProgramada(sub);
  if (baja) {
    if (pagaEnTienda) {
      // Si Stripe termina antes que la tienda, lo pendiente de la tienda vuelve a ser lo suyo.
      if (
        baja.cuando &&
        actual.store_period_end &&
        Date.parse(baja.cuando) <= Date.parse(actual.store_period_end)
      )
        await devolverPendienteDeTienda();
      const queda = subirAlDeLaTienda(plan, enCurso);
      if (isDowngrade(queda, anterior)) {
        await aplicar(userId, queda, { conservarPendiente: pendienteEsDeLaTienda(actual) });
      } else {
        await borrarPendienteDeStripe();
      }
      logger.info("webhook stripe: cancelación sin baja, el plan lo da la tienda");
      return;
    }
    // Un alta o una subida que llega ya cancelada: lo que pagó entra hoy, y la baja queda igual.
    if (plan !== anterior && !isDowngrade(anterior, plan)) {
      await aplicar(userId, plan, { periodEnd: finPeriodo, trialEndsAt: finPrueba });
    }
    const { error } = await db
      .from("profiles")
      .update({ plan_pending: "ninguno", plan_effective_at: baja.cuando })
      .eq("id", userId);
    exigir(error, "programar la baja");
    logger.info("webhook stripe: baja programada", { cuando: baja.cuando });
    return;
  }

  // Bajada de plan: se programa para el fin del período, no se aplica hoy.
  if (isDowngrade(anterior, plan) && finPeriodo) {
    // Salvo en la renovación: si esta bajada ya estaba programada y su fecha llegó (o el período
    // nuevo ya empezó), entra hoy. Sin esto, el evento de la renovación la reprogramaba para el
    // FIN del período nuevo y la persona pagaba el precio bajo con el plan alto un mes más.
    if (bajadaVencida(actual, plan, item?.current_period_start)) {
      const queda = subirAlDeLaTienda(plan, enCurso);
      await aplicar(userId, queda, { periodEnd: finPeriodo, trialEndsAt: finPrueba });
      logger.info("webhook stripe: bajada aplicada al renovar", { plan: queda });
      return;
    }
    // El plan mayor lo da la tienda y nadie pidió bajar: es un evento cualquiera (una renovación, un
    // cambio de tarjeta) de una suscripción menor. Una bajada que sí se pidió ya está programada y
    // queda igual.
    if (deTienda === anterior) {
      // Lo que la tienda dejó programado para cuando termine (quedarse sin plan, o bajar) tiene que
      // contar con lo que se paga acá: ese día queda el mayor de los dos.
      const pendiente = planMayor(plan, planDeProducto(actual?.store_product_pending));
      if (pendienteEsDeLaTienda(actual!) && actual?.plan_pending !== pendiente) {
        const { error } = await db
          .from("profiles")
          .update({ plan_pending: pendiente })
          .eq("id", userId);
        exigir(error, "ajustar lo pendiente de la tienda");
      }
      logger.info("webhook stripe: el plan mayor lo da la tienda, no se programa una bajada");
      return;
    }
    const { error } = await db
      .from("profiles")
      .update({ plan_pending: plan, plan_effective_at: finPeriodo })
      .eq("id", userId);
    exigir(error, "programar la bajada");
    logger.info("webhook stripe: bajada programada", { a: plan, cuando: finPeriodo });
    return;
  }

  // Alta o subida: de una.
  const queda = subirAlDeLaTienda(plan, enCurso);
  await aplicar(userId, queda, { periodEnd: finPeriodo, trialEndsAt: finPrueba });
  logger.info("webhook stripe: plan aplicado", { plan: queda });
}

/**
 * Cumplir un checkout a partir de su `session_id` (el que Stripe pone en la
 * `success_url` como `{CHECKOUT_SESSION_ID}`). Devuelve el plan que quedó
 * aplicado, o el motivo si no se pudo.
 *
 * `pagado: true` separa «el pago está hecho pero no quedó guardado» de «no está pagado». Solo
 * aparece DESPUÉS de comprobar que la sesión es de este usuario, está pagada y su suscripción
 * sigue dando acceso: quien llama no puede volver a pedirle el pago.
 *
 * `userId` es una defensa: un `session_id` es un dato que viaja por la URL, y
 * nadie debería poder activar una cuenta ajena pegando el id de otro checkout.
 * Con trial, Stripe marca `payment_status = "paid"` cuando la factura de $0 de
 * la prueba se procesó. Con un cupón del 100 % dice `no_payment_required`, y vale
 * solo si la sesión se completó.
 */
export async function cumplirCheckout(
  sessionId: string,
  userId: string,
): Promise<{ ok: true; plan: Plan } | { ok: false; motivo: string; pagado?: true }> {
  const stripe = getStripe();
  if (!stripe) return { ok: false, motivo: "stripe no configurado" };

  // Un `session_id` inventado o vencido hace que Stripe tire: no es motivo para
  // que la página de bienvenida se caiga, solo para no aplicar nada.
  let sesion: Stripe.Checkout.Session;
  try {
    sesion = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["subscription"] });
  } catch (err) {
    return { ok: false, motivo: err instanceof Error ? err.message : "sesión inválida" };
  }
  if (sesion.metadata?.userId !== userId) return { ok: false, motivo: "sesión de otro usuario" };
  const sinCosto = sesion.payment_status === "no_payment_required" && sesion.status === "complete";
  if (sesion.payment_status !== "paid" && !sinCosto)
    return { ok: false, motivo: `payment_status=${sesion.payment_status}` };

  let sub: Stripe.Subscription | null;
  try {
    sub =
      typeof sesion.subscription === "string"
        ? await stripe.subscriptions.retrieve(sesion.subscription)
        : sesion.subscription;
  } catch (err) {
    return { ok: false, motivo: errorDetail(err), pagado: true };
  }
  if (!sub) return { ok: false, motivo: "checkout sin suscripción", pagado: true };

  // El enlace se puede volver a abrir meses después: una suscripción que ya terminó se pone al
  // día, pero no es un pago a la espera de activarse.
  const viva = suscripcionDaAcceso(sub.status);

  // Si la base falla, la página no se cae: devuelve el motivo, y el plan lo aplica el webhook.
  try {
    await manejarSuscripcion(sub);
  } catch (err) {
    return { ok: false, motivo: errorDetail(err), ...(viva ? { pagado: true } : {}) };
  }
  if (!viva) return { ok: false, motivo: `suscripción ${sub.status}` };
  await enviarBienvenidaUnaVez({
    sessionId: sesion.id,
    email: sesion.customer_details?.email ?? sesion.customer_email,
    sub,
  });
  const plan = planDeSuscripcion(sub);
  return plan
    ? { ok: true, plan }
    : { ok: false, motivo: "precio sin plan reconocible", pagado: true };
}
