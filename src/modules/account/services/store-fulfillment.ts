import "server-only";

/**
 * CUMPLIMIENTO de una suscripción de tienda (App Store / Google Play) a partir de un evento
 * del webhook de RevenueCat. Es el espejo de `stripe-fulfillment.ts`: la ÚNICA función que
 * cambia `profiles.plan` desde la tienda, con service-role y con el mismo `aplicarPlan`, así
 * que la orfandad del hogar corre igual venga el pago de donde venga.
 *
 * Las reglas:
 *  · Compra, renovación, reactivación y extensión → se aplica el plan del producto.
 *  · Cambio de producto DIFERIDO (a un plan menor, o al mismo plan con otro período) → no
 *    está vigente hasta que vence lo pagado: `store_product_id` queda con el vigente y el
 *    nuevo espera en `store_product_pending`. Si es un plan menor, además se programa la
 *    bajada, como en Stripe. La compra o renovación que lo confirma lo promueve y limpia.
 *  · Cancelación → NO se corta hoy: se programa `ninguno` para cuando vence lo pagado.
 *  · Vencimiento → se apaga la suscripción de tienda y, si era ella la que daba el plan,
 *    la cuenta pasa a `ninguno`.
 *  · Si la cuenta también paga por Stripe («doble canal»), tiene el plan MAYOR de los dos: uno
 *    mayor de la tienda entra ya, y uno igual o menor se anota sin tocar el plan. La regla espejo
 *    vive en `manejarSuscripcion`. Si en Stripe ya había cancelado, esa baja se borra: ahora paga
 *    acá, y no se queda sin plan.
 *    Una vez anotada la compra, nuestra fila dice «tienda» aunque Stripe siga cobrando. Por eso,
 *    antes de quitar o bajar un plan, se le pregunta a Stripe (`stripeVigente`), y no se baja de lo
 *    que está pagado ahí.
 *
 * Un evento que no se puede mapear a un plan nuestro no toca la cuenta.
 *
 * Si la base falla, TIRA: la ruta responde error, RevenueCat reintenta y el evento no queda dado
 * por bueno. Por eso todo se puede repetir desde cualquier paso, y un reintento que llega después
 * de un evento más nuevo no lo pisa (`compraAtrasada`, `finAtrasado`).
 */
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { logger } from "@/lib/logger";
import { AppError } from "@/lib/errors";
import type Stripe from "stripe";
import { getStripe, suscripcionDaAcceso } from "@/lib/billing/stripe";
import { bajaProgramada } from "@/lib/billing/baja-programada";
import { isDowngrade, type Plan } from "@/lib/plan";
import {
  cambioDiferido,
  planDeEntitlements,
  planDeProducto,
  productoDeTienda,
} from "@/lib/billing/store-products";
import { planMayor, planPagadoEnStripe, subirAlDeLaTienda } from "@/lib/billing/plan-entre-canales";
import { origenDeSuscripcion, pendienteEsDeLaTienda } from "@/lib/billing/subscription-source";
import { manejarSuscripcion } from "@/modules/account/services/stripe-fulfillment";
import { aplicarPlan, programarBajada } from "@/modules/account/services/subscription-service";

/** El evento de RevenueCat, ya validado por la ruta (solo los campos que usamos). */
export type EventoTienda = {
  id: string;
  type: string;
  app_user_id?: string | null;
  original_app_user_id?: string | null;
  product_id?: string | null;
  new_product_id?: string | null;
  entitlement_ids?: string[] | null;
  expiration_at_ms?: number | null;
  /** Cuándo se generó el evento. Un reintento trae la misma hora que la primera entrega. */
  event_timestamp_ms?: number | null;
  store?: string | null;
  environment?: string | null;
  period_type?: string | null;
  cancel_reason?: string | null;
  expiration_reason?: string | null;
  transferred_from?: string[] | null;
  transferred_to?: string[] | null;
};

export type ResultadoTienda = {
  status: "applied" | "scheduled" | "updated" | "ignored" | "ok";
  motivo?: string;
};

/** Los eventos que dan (o confirman) acceso al plan del producto. */
const DAN_ACCESO = new Set([
  "INITIAL_PURCHASE",
  "RENEWAL",
  "UNCANCELLATION",
  "PRODUCT_CHANGE",
  "SUBSCRIPTION_EXTENDED",
  "TEMPORARY_ENTITLEMENT_GRANT",
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type PerfilTienda = {
  id: string;
  plan: Plan;
  plan_pending: Plan | null;
  plan_effective_at: string | null;
  stripe_subscription_id: string | null;
  store_subscription_active: boolean;
  store_platform: "ios" | "android" | null;
  store_product_id: string | null;
  store_product_pending: string | null;
  store_period_end: string | null;
  revenuecat_app_user_id: string | null;
};

const COLUMNAS =
  "id, plan, plan_pending, plan_effective_at, stripe_subscription_id, store_subscription_active, store_platform, store_product_id, store_product_pending, store_period_end, revenuecat_app_user_id";

export function plataformaDe(store: string | null | undefined): "ios" | "android" | null {
  if (store === "APP_STORE" || store === "MAC_APP_STORE") return "ios";
  if (store === "PLAY_STORE") return "android";
  return null;
}

function aIso(ms: number | null | undefined): string | null {
  return typeof ms === "number" && Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/** Margen para confiar en un `expiration_at_ms` de PRODUCT_CHANGE como fin del período. */
const UNA_HORA_MS = 60 * 60 * 1000;

/**
 * Cuándo entra la bajada de un PRODUCT_CHANGE: el fin del período que ya tenemos guardado. Solo
 * si no hay ninguno se usa el `expiration_at_ms` del evento, y únicamente si cae más de una hora
 * en el futuro (en Play es el instante del cambio, ver la rama de PRODUCT_CHANGE). null si no hay
 * una fecha creíble.
 */
function finParaBajada(guardado: string | null, delEvento: string | null): string | null {
  if (guardado) return guardado;
  if (delEvento && Date.parse(delEvento) > Date.now() + UNA_HORA_MS) return delEvento;
  return null;
}

/**
 * Quien canceló en Stripe tiene «ninguno» pendiente. Al empezar a pagar en la tienda ese pendiente
 * ya no vale: cuando Stripe termine, `manejarSuscripcion` le deja el plan de la tienda (o antes,
 * si la tienda renueva primero).
 */
function sinLaBajaDeStripe(p: PerfilTienda): { plan_pending?: null; plan_effective_at?: null } {
  return origenDeSuscripcion(p) === "stripe" && p.plan_pending === "ninguno"
    ? { plan_pending: null, plan_effective_at: null }
    : {};
}

type ErrorBase = { message: string; code?: string } | null | undefined;

/** Un error de la base corta el evento, con el paso en el log. */
function exigir(error: ErrorBase, paso: string): void {
  if (error) throw new AppError("INTERNAL", undefined, `tienda, ${paso}: ${error.message}`);
}

/** `aplicarPlan` avisa con `ok: false`; acá tiene que cortar. */
async function aplicar(...args: Parameters<typeof aplicarPlan>): Promise<void> {
  const r = await aplicarPlan(...args);
  if (!r.ok) throw new AppError("INTERNAL", undefined, "tienda, aplicar el plan");
}

/** Programa la bajada. Que el negocio la rechace no es un error; que falle la base, sí. */
async function programar(
  ...args: Parameters<typeof programarBajada>
): ReturnType<typeof programarBajada> {
  const r = await programarBajada(...args);
  if (r.falloBase) throw new AppError("INTERNAL", undefined, "tienda, programar la bajada");
  return r;
}

type CambiosTienda = Partial<
  Omit<PerfilTienda, "id" | "plan" | "plan_pending" | "plan_effective_at">
> & {
  plan_pending?: null;
  plan_effective_at?: null;
};

async function guardar(userId: string, cambios: CambiosTienda, paso: string): Promise<void> {
  const escribir = (c: CambiosTienda) =>
    createServiceRoleClient().from("profiles").update(c).eq("id", userId);
  const { error } = await escribir(cambios);
  // El id de RevenueCat es único. Si ya lo tiene otra cuenta, un reintento chocaría siempre y la
  // compra no entraría nunca: se guarda lo demás. Ese id solo sirve para buscar eventos anónimos.
  if ((error as ErrorBase)?.code === "23505" && cambios.revenuecat_app_user_id) {
    logger.warn("webhook revenuecat: el id de RevenueCat ya es de otra cuenta, no se guarda");
    const resto = { ...cambios };
    delete resto.revenuecat_app_user_id;
    exigir((await escribir(resto)).error, paso);
    return;
  }
  exigir(error, paso);
}

/**
 * La suscripción de Stripe de esta cuenta, si hoy le da acceso. Se consulta solo antes de quitar o
 * bajar un plan. Si Stripe no contesta, tira: con la duda no se le saca el plan a quien paga, y
 * RevenueCat reintenta.
 */
async function stripeVigente(p: PerfilTienda): Promise<Stripe.Subscription | null> {
  const stripe = getStripe();
  if (!stripe || !p.stripe_subscription_id) return null;
  try {
    const sub = await stripe.subscriptions.retrieve(p.stripe_subscription_id);
    return suscripcionDaAcceso(sub.status) ? sub : null;
  } catch (err) {
    if ((err as { code?: string } | null)?.code === "resource_missing") return null;
    throw err;
  }
}

/**
 * El plan que va a quedar cuando la tienda pase a `plan`, contando lo que se paga en Stripe. Para el
 * cambio diferido que anota la app (`registrarCambioDiferido`). Tira si no se pudo saber.
 */
export async function planConLoDeStripe(userId: string, plan: Plan): Promise<Plan> {
  const p = await perfil(userId);
  const enStripe = p && (await stripeVigente(p));
  return p && enStripe ? planMayor(planPagadoEnStripe(enStripe, p) ?? p.plan, plan) : plan;
}

/**
 * Termina la tienda y Stripe sigue. Si el plan de la cuenta salía de la tienda y el pagado en
 * Stripe es menor, entra HOY: para `manejarSuscripcion` sería una bajada pedida y la programaría
 * para el fin del período de Stripe, con el plan de la tienda sin pagar hasta entonces. Si en Stripe
 * pagó el mayor y pidió bajar, esa bajada sí espera su fecha (`planPagadoEnStripe`).
 */
async function dejarElDeStripe(p: PerfilTienda, sub: Stripe.Subscription): Promise<void> {
  const pagado = planPagadoEnStripe(sub, p);
  // Sin un producto reconocible, el plan salió del entitlement de esa compra.
  const deTienda = planDeProducto(p.store_product_id) ?? p.plan;
  if (pagado && p.plan === deTienda && isDowngrade(p.plan, pagado)) await aplicar(p.id, pagado);
}

/**
 * ¿El evento es de OTRA compra que la guardada? Otra tienda, otro plan u otro período. Pasa cuando
 * alguien cancela en una tienda y compra en la otra: las dos conviven hasta que vence la primera.
 */
function esOtraCompra(
  ev: EventoTienda,
  p: PerfilTienda,
  productoDelEvento: string | null,
): boolean {
  const guardado = productoDeTienda(p.store_product_id);
  const delEvento = productoDeTienda(productoDelEvento);
  if (!guardado || !delEvento) return false;
  const tienda = plataformaDe(ev.store);
  return (
    (tienda !== null && p.store_platform !== null && tienda !== p.store_platform) ||
    guardado.plan !== delEvento.plan ||
    guardado.periodo !== delEvento.periodo
  );
}

/** RevenueCat reintenta por primera vez a los 2,5 minutos. Sin la hora del evento, se supone. */
const PRIMER_REINTENTO_MS = 2 * 60 * 1000;
function esReintento(ev: EventoTienda): boolean {
  return ev.event_timestamp_ms == null || Date.now() - ev.event_timestamp_ms > PRIMER_REINTENTO_MS;
}

/**
 * ¿Esta compra o renovación llegó tarde, cuando ya pasó algo más nuevo? Entonces no da acceso ni
 * pisa fechas: no va a llegar otro vencimiento que se lo quite.
 *
 *  · El acceso ya terminó después de que se generó el evento (vencimiento o reembolso). Salvo que
 *    lo que terminó sea otra compra y esta siga vigente.
 *  · Lo que compró ya venció.
 *  · Es un reintento y la cuenta ya tiene un período más nuevo. Una subida no cuenta: puede
 *    terminar antes que el plan menor que reemplaza.
 *  · Es un reintento de un plan menor que el vigente: subió mientras tanto. El cambio a un plan
 *    menor entra al vencer lo pagado, nunca antes.
 *
 * Contra el fin guardado se comparan solo los REINTENTOS: al subir de plan en Google Play lo que
 * quedaba se acredita y el período nuevo puede terminar antes que el guardado, así que la primera
 * entrega de esa compra es legítima. PRODUCT_CHANGE solo mira lo primero: su `expiration_at_ms` no
 * es el fin de un período (ver su rama en `manejarEventoTienda`).
 */
function compraAtrasada(ev: EventoTienda, p: PerfilTienda, producto: string, plan: Plan): boolean {
  const ahora = Date.now();
  const generado = ev.event_timestamp_ms ?? null;
  const guardado = p.store_period_end ? Date.parse(p.store_period_end) : null;
  const fin = ev.expiration_at_ms ?? null;
  const otraVigente =
    ev.type !== "PRODUCT_CHANGE" && fin !== null && fin > ahora && esOtraCompra(ev, p, producto);

  if (
    !otraVigente &&
    !p.store_subscription_active &&
    guardado !== null &&
    guardado <= ahora &&
    generado !== null &&
    generado < guardado
  )
    return true;
  if (ev.type === "PRODUCT_CHANGE") return false;

  if (fin !== null && fin <= ahora) return true;
  if (guardado === null || !esReintento(ev)) return false;

  // Terminó antes de tiempo y con una fecha por delante: solo cuenta si es ese mismo período.
  if (!p.store_subscription_active)
    return producto === p.store_product_id && fin !== null && fin <= guardado;
  const vigente = planDeProducto(p.store_product_id);
  if (vigente !== null && isDowngrade(plan, vigente)) return false;
  if (fin !== null && fin < guardado) return true;
  return (
    vigente !== null &&
    isDowngrade(vigente, plan) &&
    producto !== p.store_product_pending &&
    (generado === null || generado < guardado)
  );
}

/** Un reembolso o una revocación corta el acceso antes del fin guardado: no es un evento viejo. */
const CORTAN_ANTES = new Set(["CUSTOMER_SUPPORT", "DEVELOPER_INITIATED"]);

/**
 * Lo mismo para una cancelación, un problema de cobro o un vencimiento que habla de un período
 * anterior al guardado. Si es de otra compra, terminó la vieja y la vigente sigue: no se toca nada,
 * ni en la primera entrega ni por un reembolso. Si es de la misma, solo un reintento es viejo.
 */
function finAtrasado(ev: EventoTienda, p: PerfilTienda): boolean {
  if (!p.store_period_end || ev.expiration_at_ms == null) return false;
  if (ev.expiration_at_ms >= Date.parse(p.store_period_end)) return false;
  if (p.store_subscription_active && esOtraCompra(ev, p, ev.product_id ?? null)) return true;
  return esReintento(ev) && !CORTAN_ANTES.has(ev.expiration_reason ?? ev.cancel_reason ?? "");
}

const ATRASADO: ResultadoTienda = { status: "ignored", motivo: "evento atrasado" };

async function perfil(userId: string): Promise<PerfilTienda | null> {
  const { data, error } = await createServiceRoleClient()
    .from("profiles")
    .select(COLUMNAS)
    .eq("id", userId)
    .maybeSingle();
  exigir(error, "leer la cuenta");
  return (data as PerfilTienda | null) ?? null;
}

/**
 * De un id de RevenueCat a nuestra cuenta. La app configura RevenueCat con el UUID de la
 * cuenta como `app_user_id`; si llega un id anónimo (`$RCAnonymousID:…`) se busca por el
 * `original_app_user_id` que se guardó en una compra anterior.
 */
export async function usuarioDeTienda(
  appUserId: string | null | undefined,
  originalAppUserId?: string | null,
): Promise<string | null> {
  if (appUserId && UUID.test(appUserId)) return appUserId;
  const buscado = originalAppUserId ?? appUserId;
  if (!buscado) return null;
  const { data, error } = await createServiceRoleClient()
    .from("profiles")
    .select("id")
    .eq("revenuecat_app_user_id", buscado)
    .maybeSingle();
  exigir(error, "buscar la cuenta");
  return (data?.id as string | undefined) ?? null;
}

export async function manejarEventoTienda(
  ev: EventoTienda,
  userId: string,
): Promise<ResultadoTienda> {
  const fin = aIso(ev.expiration_at_ms);
  const actual = await perfil(userId);
  if (!actual) {
    logger.warn("webhook revenuecat: cuenta sin perfil", { tipo: ev.type });
    return { status: "ignored", motivo: "sin perfil" };
  }
  const origen = origenDeSuscripcion(actual);

  if (DAN_ACCESO.has(ev.type)) {
    const producto = ev.new_product_id ?? ev.product_id ?? null;
    const plan = planDeProducto(producto) ?? planDeEntitlements(ev.entitlement_ids);
    if (!plan) {
      logger.warn("webhook revenuecat: producto sin plan reconocible", {
        tipo: ev.type,
        producto,
      });
      return { status: "ignored", motivo: "producto desconocido" };
    }
    if (compraAtrasada(ev, actual, producto ?? "", plan)) {
      logger.warn("webhook revenuecat: compra atrasada, no se aplica", { tipo: ev.type, plan });
      return ATRASADO;
    }

    if (ev.type === "PRODUCT_CHANGE" && producto && !productoDeTienda(actual.store_product_id)) {
      logger.warn("webhook revenuecat: cambio de producto sin producto actual reconocible", {
        actual: actual.store_product_id,
        nuevo: producto,
      });
    }
    // Un PRODUCT_CHANGE diferido es solo un aviso: la tienda sigue cobrando el producto de hoy
    // hasta que vence lo pagado. El vigente no se toca; el nuevo queda pendiente.
    //
    // Ningún PRODUCT_CHANGE escribe `store_period_end`: en Google Play su `expiration_at_ms` es
    // el instante del cambio, no el fin del período (evento de sandbox
    // 3e241fdb-9450-412a-a175-7d51f8177a0b: event_timestamp_ms 1793298977772, expiration_at_ms
    // 1793298977771). Escribirlo dejaba el período vencido y la bajada programada para «ahora»:
    // el cron la aplicaba días antes de tiempo, y desde Max+ desalojaba al hogar. El fin nuevo
    // lo escribe la compra o renovación que confirma el cambio (INITIAL_PURCHASE en Play,
    // RENEWAL en Apple).
    const diferido =
      ev.type === "PRODUCT_CHANGE" &&
      producto !== null &&
      cambioDiferido(actual.store_product_id, producto);

    const cuenta = {
      store_subscription_active: true,
      store_platform: plataformaDe(ev.store) ?? actual.store_platform,
      revenuecat_app_user_id:
        ev.original_app_user_id ?? actual.revenuecat_app_user_id ?? ev.app_user_id ?? null,
      ...sinLaBajaDeStripe(actual),
    };
    await guardar(
      userId,
      diferido
        ? { ...cuenta, store_product_pending: producto }
        : // Compra, renovación o subida: este producto es el vigente, y un cambio diferido
          // que esperaba ya entró (o se descartó).
          // Caso conocido, aceptado: si el pedido diferido llega segundos antes de una
          // renovación que todavía trae el producto viejo, el cambio entra el ciclo siguiente
          // pero acá el pendiente se pierde. El plan queda correcto (lo aplica la compra que
          // confirma el cambio) y un segundo cambio en ese ciclo cae en CAMBIO_RECHAZADO.
          {
            ...cuenta,
            store_product_id: producto,
            store_product_pending: null,
            ...(ev.type === "PRODUCT_CHANGE" ? {} : { store_period_end: fin }),
          },
      "guardar la compra",
    );

    // Con las dos vivas queda el plan mayor de los dos pagados. Al empezar en la tienda, lo pagado
    // en Stripe es el plan de la cuenta. Después `origen` dice «store» aunque Stripe siga cobrando:
    // se le pregunta, salvo que la tienda dé uno mayor que el que ya tiene.
    let queda: Plan = plan;
    if (origen === "stripe") {
      queda = diferido ? actual.plan : subirAlDeLaTienda(actual.plan, plan);
    } else if (origen === "store" && !isDowngrade(plan, actual.plan)) {
      const enStripe = await stripeVigente(actual);
      if (enStripe) {
        // En un reintento la fila ya puede tener el producto nuevo, y no dice de dónde salió el plan.
        const fila = esReintento(ev) ? { ...actual, store_product_id: null } : actual;
        // Un precio que no se reconoce no baja a nadie: queda el plan que tiene.
        const pagado = planPagadoEnStripe(enStripe, fila);
        queda = planMayor(pagado ?? actual.plan, plan);
      }
    }
    if (queda === actual.plan && queda !== plan) {
      logger.warn("webhook revenuecat: doble canal, la cuenta ya paga por Stripe", {
        tipo: ev.type,
        plan,
      });
      return { status: "ignored", motivo: "doble canal" };
    }

    // El cambio a un plan menor lo cobra la tienda recién al renovar: hasta entonces sigue
    // en el plan que pagó (la misma regla que Stripe). La compra o renovación con el producto
    // nuevo lo aplica cuando llega. El mismo plan con otro período no toca el plan.
    if (diferido && !isDowngrade(actual.plan, queda)) {
      logger.info("webhook revenuecat: cambio de período programado", { producto });
      return { status: "scheduled" };
    }
    if (ev.type === "PRODUCT_CHANGE" && isDowngrade(actual.plan, queda)) {
      // La fecha es el fin guardado, no el `expiration_at_ms` del evento (ver arriba).
      const cuando = finParaBajada(actual.store_period_end, fin);
      if (!cuando) {
        // Sin fecha creíble no se adivina: la compra o renovación que confirma el cambio aplica
        // el plan nuevo igual.
        logger.warn("webhook revenuecat: bajada sin fecha de fin, no se programa", { a: queda });
        return { status: "ignored", motivo: "bajada sin fecha de fin" };
      }
      const r = await programar(userId, queda, cuando);
      logger.info("webhook revenuecat: bajada programada", { a: queda, cuando: r.cambiaEl });
      return r.ok ? { status: "scheduled" } : { status: "ignored", motivo: r.message };
    }

    // El mismo plan en los dos canales: una bajada pedida en Stripe sigue en pie. Dice hasta cuándo
    // está pagado ahí, por si la tienda termina antes.
    const bajadaDeStripe =
      queda === actual.plan &&
      actual.stripe_subscription_id !== null &&
      actual.plan_pending !== null &&
      actual.plan_pending !== "ninguno" &&
      !pendienteEsDeLaTienda(actual);
    if (bajadaDeStripe) await aplicar(userId, queda, { conservarPendiente: true });
    else await aplicar(userId, queda);
    logger.info("webhook revenuecat: plan aplicado", { tipo: ev.type, plan: queda });
    return { status: "applied" };
  }

  switch (ev.type) {
    case "CANCELLATION": {
      if (finAtrasado(ev, actual)) return ATRASADO;
      // Sin renovación no entra ningún cambio diferido.
      await guardar(
        userId,
        { store_product_pending: null, ...(fin ? { store_period_end: fin } : {}) },
        "guardar la cancelación",
      );
      // Si Stripe sigue más allá de esta fecha, la cuenta no se queda sin plan ese día.
      const enStripe = await stripeVigente(actual);
      const finEnStripe = enStripe && bajaProgramada(enStripe)?.cuando;
      const terminaAntes =
        finEnStripe && Date.parse(finEnStripe) <= Date.parse(fin ?? actual.store_period_end ?? "");
      if (origen !== "store" || (enStripe && !terminaAntes)) {
        // Ese día queda el de Stripe. Si es menor se programa, igual que la baja de quien paga solo
        // acá: la pantalla lo dice, y si el vencimiento no llega lo aplica el cron.
        const pagado = enStripe && planPagadoEnStripe(enStripe, actual);
        const cuando = fin ?? actual.store_period_end;
        if (origen === "store" && pagado && cuando && isDowngrade(actual.plan, pagado)) {
          const r = await programar(userId, pagado, cuando);
          logger.info("webhook revenuecat: sigue en Stripe", { a: pagado, cuando: r.cambiaEl });
          return { status: "scheduled" };
        }
        // El cambio que esperaba en la tienda ya no entra.
        if (actual.plan_pending !== null && pendienteEsDeLaTienda(actual))
          await guardar(
            userId,
            { plan_pending: null, plan_effective_at: null },
            "borrar el cambio",
          );
        return { status: "ignored", motivo: "el plan no viene de la tienda" };
      }
      const r = await programar(userId, "ninguno", fin ?? actual.store_period_end);
      logger.info("webhook revenuecat: baja programada", { cuando: r.cambiaEl });
      return r.ok ? { status: "scheduled" } : { status: "ignored", motivo: r.message };
    }

    case "EXPIRATION": {
      if (finAtrasado(ev, actual)) return ATRASADO;
      const sigueEnStripe = await stripeVigente(actual);
      // El plan primero y la tienda después: al revés, un fallo en el medio dejaba la cuenta sin
      // origen «tienda», y el reintento ya no le quitaba el plan.
      if (sigueEnStripe) await dejarElDeStripe(actual, sigueEnStripe);
      else if (origen === "store") await aplicar(userId, "ninguno");
      await guardar(
        userId,
        {
          store_subscription_active: false,
          // Qué compra terminó: con esto una atrasada se distingue de una compra nueva.
          ...(ev.product_id
            ? {
                store_product_id: ev.product_id,
                store_platform: plataformaDe(ev.store) ?? actual.store_platform,
              }
            : {}),
          store_product_pending: null,
          store_period_end: fin ?? actual.store_period_end,
        },
        "guardar el vencimiento",
      );
      if (sigueEnStripe) {
        // Con la tienda apagada, el plan lo vuelve a dar Stripe.
        await manejarSuscripcion(sigueEnStripe);
        logger.info("webhook revenuecat: venció la tienda, el plan lo da Stripe");
        return { status: "updated" };
      }
      if (origen !== "store") {
        logger.info("webhook revenuecat: vencimiento sin efecto en el plan", { origen });
        return { status: "updated" };
      }
      logger.info("webhook revenuecat: cuenta sin plan");
      return { status: "applied" };
    }

    case "BILLING_ISSUE": {
      logger.warn("webhook revenuecat: problema de cobro en la tienda", { cuando: fin });
      if (finAtrasado(ev, actual)) return ATRASADO;
      if (fin) await guardar(userId, { store_period_end: fin }, "guardar el problema de cobro");
      return { status: "updated" };
    }

    default:
      return { status: "ignored", motivo: `tipo ${ev.type}` };
  }
}

/** RevenueCat manda varios ids de la misma cuenta, alias incluidos: el primero que sea nuestro. */
async function primeraCuenta(ids: string[] | null | undefined): Promise<string | null> {
  for (const id of ids ?? []) {
    const cuenta = await usuarioDeTienda(id);
    if (cuenta) return cuenta;
  }
  return null;
}

/**
 * TRANSFER: la compra pasó de una cuenta de RevenueCat a otra (la persona restauró
 * compras con otra cuenta). Se mueven las columnas de tienda; el origen queda sin plan
 * SOLO si su plan venía de la tienda, y el destino recibe el plan del producto salvo que
 * ya pague por Stripe uno igual o mayor.
 *
 * El origen se vacía al FINAL, cuando todo lo demás ya está: es lo que hay que copiar, y si algo
 * falla antes, el reintento lo vuelve a encontrar.
 *
 * Con el origen sin una compra activa no se pisa el destino. Si el destino ya tiene una, está
 * terminado; si no, la compra del origen puede estar esperando su propio reintento: se responde
 * error para que esta transferencia vuelva después. Darla por hecha dejaba el plan en la cuenta
 * equivocada.
 */
export async function transferirTienda(ev: EventoTienda): Promise<ResultadoTienda> {
  const desdeId = await primeraCuenta(ev.transferred_from);
  const haciaId = await primeraCuenta(ev.transferred_to);
  if (!desdeId || !haciaId || desdeId === haciaId) {
    logger.warn("webhook revenuecat: transferencia sin cuentas reconocibles", {
      desde: Boolean(desdeId),
      hacia: Boolean(haciaId),
    });
    return { status: "ignored", motivo: "transferencia sin cuentas" };
  }

  const desde = await perfil(desdeId);
  const hacia = await perfil(haciaId);
  if (!desde || !hacia) return { status: "ignored", motivo: "sin perfil" };

  if (!desde.store_subscription_active) {
    if (!hacia.store_subscription_active)
      throw new AppError("CONFLICT", undefined, "tienda, transferencia antes que la compra");
    logger.info("webhook revenuecat: transferencia sin compra en el origen, no se toca el destino");
    return { status: "ignored", motivo: "origen sin compra" };
  }

  const plan = planDeProducto(desde.store_product_id);
  const origenDesde = origenDeSuscripcion(desde);
  const finDesde = desde.store_period_end ? Date.parse(desde.store_period_end) : null;
  const finHacia = hacia.store_period_end ? Date.parse(hacia.store_period_end) : null;

  // En un reintento, el período que se iba a pasar pudo vencer: los eventos que siguieron ya fueron
  // al destino, y copiarlo le daría un plan que nadie le va a quitar.
  const vencida = esReintento(ev) && finDesde !== null && finDesde <= Date.now();
  // El destino ya recibió esta compra (un intento anterior) o tiene una renovación más nueva.
  const yaLaTiene =
    hacia.store_product_id !== null &&
    hacia.store_product_id === desde.store_product_id &&
    finDesde !== null &&
    finHacia !== null &&
    finHacia >= finDesde;
  // Con la compra ya copiada, la cuenta parece de tienda aunque pague por Stripe.
  const pagaStripe =
    origenDeSuscripcion(hacia) === "stripe" ||
    (yaLaTiene && hacia.stripe_subscription_id !== null && hacia.plan !== "ninguno");

  if (!vencida) {
    if (!yaLaTiene) {
      const idNuevo = ev.transferred_to?.[0] ?? desde.revenuecat_app_user_id;
      // `revenuecat_app_user_id` es único: se libera de quien lo tenga antes de escribirlo. El resto
      // del origen queda como está, también su propio id: con él lo encuentra el reintento.
      if (idNuevo) {
        const { error } = await createServiceRoleClient()
          .from("profiles")
          .update({ revenuecat_app_user_id: null })
          .eq("revenuecat_app_user_id", idNuevo)
          .neq("id", haciaId);
        exigir(error, "liberar el id de RevenueCat");
      }
      await guardar(
        haciaId,
        {
          store_subscription_active: true,
          store_platform: desde.store_platform,
          store_product_id: desde.store_product_id,
          store_product_pending: desde.store_product_pending,
          store_period_end: desde.store_period_end,
          revenuecat_app_user_id: idNuevo,
          ...sinLaBajaDeStripe(hacia),
        },
        "pasar la compra al destino",
      );
    }
    const activa = !yaLaTiene || hacia.store_subscription_active;
    if (plan && activa) {
      const web = pagaStripe ? null : await stripeVigente(hacia);
      const pagado = pagaStripe ? hacia.plan : web && planPagadoEnStripe(web, hacia);
      const queda = pagado ? planMayor(pagado, plan) : plan;
      const igual = queda === hacia.plan;
      // Sigue mandando Stripe: una bajada pedida ahí no se pierde.
      if (igual && web && !pendienteEsDeLaTienda(hacia))
        await aplicar(haciaId, queda, { conservarPendiente: true });
      else if (!pagaStripe || !igual) await aplicar(haciaId, queda);
    }
  }

  const sigueEnStripe = await stripeVigente(desde);
  if (sigueEnStripe) await dejarElDeStripe(desde, sigueEnStripe);
  else if (origenDesde === "store") await aplicar(desdeId, "ninguno");
  await guardar(
    desdeId,
    {
      store_subscription_active: false,
      store_platform: null,
      store_product_id: null,
      store_product_pending: null,
      store_period_end: null,
      revenuecat_app_user_id: null,
    },
    "vaciar el origen",
  );
  // El origen también paga por Stripe: sin la tienda, su plan vuelve a salir de ahí.
  if (sigueEnStripe) await manejarSuscripcion(sigueEnStripe);
  logger.info("webhook revenuecat: transferencia aplicada", { plan });
  return { status: "applied" };
}
