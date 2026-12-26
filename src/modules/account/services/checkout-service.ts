import "server-only";

/**
 * Checkout y portal de facturación.
 *
 * La regla del negocio: la tarjeta se registra AL ABRIR LA CUENTA, no se cobra
 * durante los 14 días, y el primer cargo cae al vencer la prueba. En Stripe eso
 * es `trial_period_days` + `payment_method_collection: "always"` — sin lo
 * segundo, Stripe deja pasar la prueba sin pedir tarjeta y el día 15 no hay con
 * qué cobrar.
 *
 * Claude nunca ve ni maneja los datos de la tarjeta: los pide Stripe en su
 * propio dominio y nosotros solo recibimos el resultado por webhook.
 */
import { createHash } from "node:crypto";
import type Stripe from "stripe";
import {
  getStripe,
  precioDe,
  PrecioNoDisponible,
  suscripcionDaAcceso,
  tienePrecioReferido,
} from "@/lib/billing/stripe";
import { bajaProgramada } from "@/lib/billing/baja-programada";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { logger } from "@/lib/logger";
import { errorDetail } from "@/lib/errors";
import { esPlanEnVenta, TRIAL_DAYS, type PaidPlan, type Periodo } from "@/lib/plan";
import { tiersV2Enabled } from "@/lib/flags";
import { attributeReferralFromCookie } from "@/lib/referrals/service";
import { referidoVigente } from "@/lib/referrals/aplicar";
import { origenDeSuscripcion } from "@/lib/billing/subscription-source";
// En un solo sentido: `stripe-fulfillment` no puede importar nada de acá (sería un ciclo).
import { manejarSuscripcion } from "@/modules/account/services/stripe-fulfillment";

import { formatDayMonthLong } from "@/lib/format";
/**
 * Cliente de Stripe de este usuario; lo crea la primera vez y lo guarda.
 *
 * Si la base falla al leerlo o al guardarlo, tira y no se abre ningún pago: seguir con un cliente
 * nuevo dejaría a la cuenta con dos, y las suscripciones del primero no se verían más.
 */
async function clienteDe(userId: string, email: string | null): Promise<string> {
  const stripe = getStripe();
  if (!stripe) throw new Error("Stripe no está configurado.");
  const db = createServiceRoleClient();

  const { data, error } = await db
    .from("profiles")
    .select("stripe_customer_id")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(`leer el cliente de Stripe: ${error.message}`);
  const existente = data?.stripe_customer_id as string | null | undefined;
  if (existente) return existente;

  // `metadata.userId` es el hilo que permite volver del evento de Stripe a la
  // cuenta nuestra sin depender del correo (que el usuario puede cambiar).
  // La clave es por cuenta: dos pedidos a la vez, o uno nuevo después de no poder guardarlo,
  // reciben el MISMO cliente (Stripe la recuerda al menos 24 h). Lleva la huella del correo porque
  // Stripe rechaza una clave repetida con otros datos: quien lo cambió no podría pagar por un día.
  const huella = createHash("sha256")
    .update(email ?? "")
    .digest("hex")
    .slice(0, 16);
  const cliente = await stripe.customers.create(
    { email: email ?? undefined, metadata: { userId } },
    { idempotencyKey: `cliente-${userId}-${huella}` },
  );
  const { error: alGuardar } = await db
    .from("profiles")
    .update({ stripe_customer_id: cliente.id })
    .eq("id", userId);
  if (alGuardar) throw new Error(`guardar el cliente de Stripe: ${alGuardar.message}`);
  return cliente.id;
}

/**
 * La suscripción que hoy le da acceso a este cliente, según STRIPE. Nuestra fila puede no saberlo:
 * la persona pagó y la base falló al guardar. Recorre todas las páginas.
 */
async function suscripcionVigente(
  stripe: Stripe,
  customer: string,
): Promise<Stripe.Subscription | null> {
  const vigentes: Stripe.Subscription[] = [];
  let desde: string | undefined;
  do {
    const pagina = await stripe.subscriptions.list({
      customer,
      status: "all",
      limit: 100,
      ...(desde ? { starting_after: desde } : {}),
    });
    vigentes.push(...pagina.data.filter((s) => suscripcionDaAcceso(s.status)));
    desde = pagina.has_more ? pagina.data.at(-1)?.id : undefined;
  } while (desde);

  if (vigentes.length > 1) {
    logger.error("crearCheckout: la cuenta tiene más de una suscripción viva en Stripe", {
      cuantas: vigentes.length,
    });
  }
  // Con más de una, la que sigue; una cancelada termina sola.
  return vigentes.find((s) => !bajaProgramada(s)) ?? vigentes[0] ?? null;
}

/** ¿Este cliente ya paga, según Stripe? Si es así, pone la cuenta al día. */
async function alDiaSiYaPaga(stripe: Stripe, customer: string): Promise<boolean> {
  const vigente = await suscripcionVigente(stripe, customer);
  if (!vigente) return false;
  logger.warn("crearCheckout: Stripe tiene una suscripción que la cuenta no");
  try {
    await manejarSuscripcion(vigente);
  } catch (err) {
    logger.error("crearCheckout: pagó y no se pudo poner al día", { message: errorDetail(err) });
  }
  return true;
}

/** Cuánto dura una clave de sesión. Si Stripe falló al crearla, repetiría ese error hasta 24 h. */
const VENTANA_CLAVE_MS = 10 * 60 * 1000;

/** Las sesiones de pago de este cliente. Recorre todas las páginas. */
async function sesionesDe(
  stripe: Stripe,
  customer: string,
  filtro: { status?: "open" } = {},
): Promise<Stripe.Checkout.Session[]> {
  const sesiones: Stripe.Checkout.Session[] = [];
  let desde: string | undefined;
  do {
    const pagina = await stripe.checkout.sessions.list({
      customer,
      limit: 100,
      ...filtro,
      ...(desde ? { starting_after: desde } : {}),
    });
    sesiones.push(...pagina.data);
    desde = pagina.has_more ? pagina.data.at(-1)?.id : undefined;
  } while (desde);
  return sesiones;
}

/**
 * Cierra los pagos que este cliente dejó abiertos: con dos pestañas, cada una con el suyo, se
 * podían pagar los dos. Queda en pie solo el que se abre después de esto.
 *
 * Devuelve la clave de idempotencia de esa sesión nueva. Sale de las sesiones que el cliente tenía
 * AL LISTAR: dos pedidos a la vez ven las mismas, mandan la misma clave y Stripe les da una sola
 * sesión. Un intento posterior ya ve una más, así que otro plan u otro período abre el suyo. Por
 * eso se piden las de cualquier estado y no solo las abiertas: con dos consultas, un pago abierto
 * entre una y otra quedaría sin cerrar.
 *
 * `completada`: alguno se pagó antes de que lo pudiéramos cerrar.
 */
async function cerrarPagosAbiertos(
  stripe: Stripe,
  customer: string,
): Promise<{ clave: string; completada: boolean }> {
  const sesiones = await sesionesDe(stripe, customer);
  let completada = false;
  for (const { id, status, mode } of sesiones) {
    if (status !== "open" || mode !== "subscription") continue;
    try {
      await stripe.checkout.sessions.expire(id);
    } catch (err) {
      // El error no dice por qué: se mira cómo quedó. Si sigue abierta (o no se puede leer), tira y
      // no se abre otro pago.
      const ahora = await stripe.checkout.sessions.retrieve(id);
      if (ahora.status === "complete") completada = true;
      else if (ahora.status !== "expired") throw err;
    }
  }

  const huella = createHash("sha256")
    .update(
      sesiones
        .map((s) => s.id)
        .sort()
        .join(),
    )
    .digest("hex")
    .slice(0, 32);
  const ventana = Math.floor(Date.now() / VENTANA_CLAVE_MS);
  return { clave: `checkout-${customer}-${huella}-${ventana}`, completada };
}

/**
 * Sesión de checkout para suscribirse o subir de plan.
 * Devuelve la URL a la que hay que mandar al usuario.
 */
/** Fecha del primer cobro si la prueba empieza hoy, en español de Costa Rica. */
export function fechaPrimerCobro(desde: Date = new Date()): string {
  const d = new Date(desde);
  d.setDate(d.getDate() + TRIAL_DAYS);
  return formatDayMonthLong(d);
}

export async function crearCheckout(input: {
  userId: string;
  email: string | null;
  plan: PaidPlan;
  /**
   * Cada cuánto se cobra. Mensual si no viene: /suscripcion todavía no elige período (el
   * cambio de período por Stripe queda fuera de esta serie).
   */
  periodo?: Periodo;
  /** Ya usó la prueba antes: no se le regala otra. */
  yaUsoPrueba: boolean;
  baseUrl: string;
  /**
   * De dónde viene la persona. Decide a dónde vuelve:
   *  · `empezar` — alta desde la web: al terminar va a /bienvenida con el
   *    `session_id`, que la página usa para CUMPLIR el checkout por su cuenta
   *    sin depender de que el webhook haya llegado; si cancela, vuelve a
   *    /empezar con su plan y la cuenta ya creada («Reanudar pago»).
   *  · `suscripcion` — cambio de plan desde adentro: vuelve a /suscripcion.
   */
  origen?: "empezar" | "suscripcion";
}): Promise<{
  ok: boolean;
  url?: string;
  message?: string;
  /**
   * `precio_no_disponible`: ese plan no tiene precio activo en ese período.
   * `ya_suscrito`: la cuenta ya paga por la web. No se abre otro pago.
   */
  motivo?: "precio_no_disponible" | "ya_suscrito";
}> {
  const stripe = getStripe();
  if (!stripe) return { ok: false, message: "El cobro todavía no está habilitado." };

  // Solo se cobra lo que hoy está a la venta (planes de hoy o nuevos, según la bandera). Las
  // pantallas ya filtran; esta es la última puerta antes de abrir un pago.
  if (!esPlanEnVenta(input.plan, tiersV2Enabled())) {
    logger.warn("crearCheckout: plan fuera de venta", { plan: input.plan });
    return { ok: false, message: "Ese plan no está a la venta." };
  }

  const origen = input.origen ?? "suscripcion";
  const periodo: Periodo = input.periodo ?? "mensual";
  const vuelta =
    origen === "empezar"
      ? {
          // `{CHECKOUT_SESSION_ID}` es literal: Stripe lo sustituye al redirigir.
          success_url: `${input.baseUrl}/bienvenida?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${input.baseUrl}/empezar?plan=${input.plan}&periodo=${periodo}&reanudar=1`,
        }
      : {
          success_url: `${input.baseUrl}/suscripcion?listo=1`,
          cancel_url: `${input.baseUrl}/suscripcion?cancelado=1`,
        };

  // Lo que la persona más teme no es el precio: es olvidarse de cancelar y que le
  // cobren. Decirlo con fecha exacta al lado del botón de pago es lo que en el caso
  // Blinkist subió los inicios de prueba 23 % y bajó las quejas 55 %.
  const aviso = input.yaUsoPrueba
    ? "Tu suscripción empieza hoy. Podés cancelarla cuando querás desde Configuración."
    : `Hoy no pagás nada. Tu primer cobro sería el ${fechaPrimerCobro()}; te avisamos por correo antes, y cancelás en un clic desde Configuración.`;

  try {
    // Un checkout abre una suscripción NUEVA. Si la cuenta ya paga por la web, otra suscripción
    // sería un segundo cobro: el cambio de plan va por `cambiarPlanStripe`, nunca por acá.
    const yaSuscrito = { ok: false, motivo: "ya_suscrito", message: MENSAJE_YA_SUSCRITO } as const;
    if (await pagaPorLaWeb(input.userId)) {
      logger.warn("crearCheckout: la cuenta ya tiene una suscripción web");
      return yaSuscrito;
    }

    const customer = await clienteDe(input.userId, input.email);
    // Nuestra fila dice que no paga; antes de cobrar se le pregunta a Stripe. Si la consulta falla,
    // cae al catch y no se abre el pago: es preferible no cobrar a cobrar dos veces.
    if (await alDiaSiYaPaga(stripe, customer)) return yaSuscrito;

    const referido = await conCodigoDeReferido(input.userId, input.plan);
    // Solo el precio del período elegido (y de la variante con código si corresponde). Si no
    // existe, se corta acá: cobrar el mensual a quien eligió el anual, o el de lista a quien
    // vio el precio con código, es peor que no abrir el pago.
    const price = await precioDe(input.plan, periodo, referido);

    // Recién acá, con todo listo para abrir el nuevo, se cierran los pagos que quedaron abiertos. Y
    // se vuelve a preguntar: pudo pagar uno de ellos en el medio.
    const { clave, completada } = await cerrarPagosAbiertos(stripe, customer);
    if (await alDiaSiYaPaga(stripe, customer)) return yaSuscrito;
    if (completada) {
      // Pagó recién y Stripe todavía no muestra la suscripción: no se le vuelve a pedir el pago.
      logger.warn("crearCheckout: pago completado, falta ver la suscripción");
      return yaSuscrito;
    }

    const params: Stripe.Checkout.SessionCreateParams = {
      mode: "subscription",
      customer,
      line_items: [{ price, quantity: 1 }],
      // Cobramos solo en dólares. Sin esto manda el ajuste del panel de Stripe (Adaptive
      // Pricing), que convierte el precio a la moneda local de la persona, con su propio cambio.
      adaptive_pricing: { enabled: false },
      // Sin esto, Stripe omite la tarjeta cuando hay prueba y el día 15 no hay
      // método de pago: la suscripción se cae sola.
      payment_method_collection: "always",
      subscription_data: {
        ...(input.yaUsoPrueba ? {} : { trial_period_days: TRIAL_DAYS }),
        metadata: {
          userId: input.userId,
          plan: input.plan,
          periodo,
          ...(referido ? { referido: "1" } : {}),
        },
      },
      metadata: {
        userId: input.userId,
        plan: input.plan,
        periodo,
        ...(referido ? { referido: "1" } : {}),
      },
      // Sin `locale`, Stripe elige el idioma por el navegador y a buena parte de
      // Costa Rica le salía el checkout en inglés. `es-419` es el español de
      // Latinoamérica.
      locale: "es-419",
      custom_text: { submit: { message: aviso } },
      // Sin `after_expiration.recovery`: ese enlace vale 30 días y crea una copia de la sesión sin
      // pasar por acá, así que alguien que ya paga podría abrir otra suscripción. Quien dejó el pago
      // a medias vuelve por /empezar.
      ...vuelta,
      allow_promotion_codes: true,
    };
    const sesion = await stripe.checkout.sessions.create(params, { idempotencyKey: clave });

    // Dos pedidos a la vez justo en el cambio de ventana llevan claves distintas y abren dos. El que
    // creó último siempre ve la otra: cierra la suya y pide probar de nuevo. Quien llama nunca
    // recibe la dirección de un pago que no sea el único abierto.
    const otra = (await sesionesDe(stripe, customer, { status: "open" })).some(
      (s) => s.mode === "subscription" && s.id !== sesion.id,
    );
    if (otra) {
      await stripe.checkout.sessions.expire(sesion.id);
      throw new Error("había otro pago abierto a la vez");
    }

    if (!sesion.url) return { ok: false, message: "Stripe no devolvió una URL de pago." };
    return { ok: true, url: sesion.url };
  } catch (err) {
    if (err instanceof PrecioNoDisponible) {
      logger.error("crearCheckout: precio no disponible", { plan: err.plan, periodo: err.periodo });
      return {
        ok: false,
        motivo: "precio_no_disponible",
        message: MENSAJE_PRECIO_NO_DISPONIBLE[periodo],
      };
    }
    logger.error("crearCheckout falló", { message: err instanceof Error ? err.message : "?" });
    return { ok: false, message: "No pudimos abrir el pago. Intentá de nuevo." };
  }
}

/**
 * ¿Este checkout va con el precio con código de referido? Antes de elegir el precio se corre la
 * atribución (la cookie `ca_ref` → fila en `referrals`): hasta ahora corría recién en
 * /bienvenida, después de pagar, y el descuento no habría llegado nunca. Solo con los planes
 * nuevos (la bandera) y un plan que tenga precio con código; y la variante se conserva en
 * cualquier plan o período nuevo, porque sale de la cuenta, no de la suscripción anterior.
 */
export async function conCodigoDeReferido(userId: string, plan: PaidPlan): Promise<boolean> {
  if (!tiersV2Enabled() || !tienePrecioReferido(plan)) return false;
  await attributeReferralFromCookie();
  return referidoVigente(userId);
}

export const MENSAJE_YA_SUSCRITO =
  "Ya tenés una suscripción activa. Cambiá de plan desde «Tu plan», sin pagar dos veces.";

/**
 * ¿La cuenta ya tiene una suscripción viva de Stripe? Lo dice nuestra fila, sin llamar a Stripe.
 * Si no se puede leer, tira: «no sé» no es «no paga».
 */
async function pagaPorLaWeb(userId: string): Promise<boolean> {
  const { data, error } = await createServiceRoleClient()
    .from("profiles")
    .select("plan, stripe_subscription_id, store_subscription_active")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(`leer la suscripción: ${error.message}`);
  return (
    origenDeSuscripcion({
      plan: data?.plan as string | undefined,
      stripe_subscription_id: data?.stripe_subscription_id as string | null | undefined,
      store_subscription_active: data?.store_subscription_active as boolean | undefined,
    }) === "stripe"
  );
}

/** Lo que ve la persona cuando el período que eligió no tiene precio en Stripe. */
export const MENSAJE_PRECIO_NO_DISPONIBLE: Record<Periodo, string> = {
  anual:
    "El pago anual de ese plan no está disponible en este momento. Elegí el pago mensual o probá más tarde.",
  mensual:
    "El pago mensual de ese plan no está disponible en este momento. Probá más tarde o escribinos.",
};

/**
 * Portal de facturación de Stripe: cambiar tarjeta, ver facturas, cancelar.
 * Cancelar desde acá deja una baja programada (`bajaProgramada`) y el webhook programa la
 * bajada a `ninguno` para esa fecha — la misma regla de siempre.
 */
export async function crearPortal(input: {
  userId: string;
  baseUrl: string;
}): Promise<{ ok: boolean; url?: string; message?: string }> {
  const stripe = getStripe();
  if (!stripe) return { ok: false, message: "El cobro todavía no está habilitado." };

  const db = createServiceRoleClient();
  const { data } = await db
    .from("profiles")
    .select("stripe_customer_id")
    .eq("id", input.userId)
    .maybeSingle();
  const customer = data?.stripe_customer_id as string | null | undefined;
  if (!customer) return { ok: false, message: "Todavía no tenés una suscripción." };

  try {
    const sesion = await stripe.billingPortal.sessions.create({
      customer,
      // Español latinoamericano, como el checkout: sin esto sale en el idioma del navegador.
      locale: "es-419",
      return_url: `${input.baseUrl}/suscripcion`,
    });
    return { ok: true, url: sesion.url };
  } catch (err) {
    logger.error("crearPortal falló", { message: err instanceof Error ? err.message : "?" });
    return { ok: false, message: "No pudimos abrir la facturación." };
  }
}
