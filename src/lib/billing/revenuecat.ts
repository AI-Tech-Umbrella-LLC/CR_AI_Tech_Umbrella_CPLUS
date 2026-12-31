import "server-only";

/**
 * ¿La suscripción de la tienda se va a renovar? Se le pregunta a RevenueCat, porque nuestra fila no
 * siempre lo sabe: si Stripe sigue vivo, una cancelación en la tienda no deja rastro ahí.
 *
 * Usa la clave PÚBLICA del SDK de cada tienda, que es la que la documentación usa para esta lectura
 * (revenuecat.com/docs/customers/customer-info). RevenueCat puede tardar en enterarse de una
 * cancelación.
 *
 * Solo contesta con todo confirmado. Sin clave, sin respuesta o con una forma que no se
 * reconoce, devuelve `null`: no se afirma un cobro que no se pudo comprobar.
 */
import { z } from "zod";

import type { Tienda } from "@/lib/billing/aviso-tienda-borrado";
import { planDeProducto } from "@/lib/billing/store-products";
import { logger } from "@/lib/logger";
import type { PaidPlan } from "@/lib/plan";

const ESPERA_MS = 3_000;

const fecha = z.string().nullish();
const respuesta = z.object({
  subscriber: z.object({
    subscriptions: z.record(
      z.string(),
      z.object({
        store: z.string(),
        is_sandbox: z.boolean(),
        expires_date: fecha,
        // Tienen que venir, aunque sea en null: sin el dato no se sabe si canceló.
        unsubscribe_detected_at: z.string().nullable(),
        billing_issues_detected_at: z.string().nullable(),
        refunded_at: fecha,
        /** "trial" en la prueba gratis. */
        period_type: z.string().nullish(),
        /** Cuándo vuelve, si la pausó en Google Play. */
        auto_resume_date: fecha,
        /** "FAMILY_SHARED": la paga un familiar. */
        ownership_type: z.string().nullish(),
      }),
    ),
  }),
});

const TIENDAS: Record<Tienda, readonly string[]> = {
  ios: ["app_store", "mac_app_store"],
  android: ["play_store"],
};

/** Las NEXT_PUBLIC_* se reemplazan en el build: hay que nombrarlas literalmente. */
function clave(plataforma: Tienda): string | null {
  const k =
    plataforma === "ios"
      ? process.env.NEXT_PUBLIC_REVENUECAT_IOS_KEY
      : process.env.NEXT_PUBLIC_REVENUECAT_ANDROID_KEY;
  return k?.trim() || null;
}

/**
 * `appUserId` tiene que ser el de una compra ya registrada: esta consulta crea el cliente en
 * RevenueCat si no existe.
 */
export async function renovacionEnLaTienda(p: {
  appUserId: string;
  plataforma: Tienda;
  plan: PaidPlan;
}): Promise<{ enPrueba: boolean } | null> {
  const k = clave(p.plataforma);
  if (!k) return null;
  try {
    const r = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(p.appUserId)}`,
      {
        headers: { Authorization: `Bearer ${k}` },
        cache: "no-store",
        signal: AbortSignal.timeout(ESPERA_MS),
      },
    );
    if (!r.ok) {
      // El estado distingue una clave mal puesta (401) de una caída.
      logger.warn("revenuecat: no se pudo confirmar la renovación", { estado: r.status });
      return null;
    }
    const { subscriber } = respuesta.parse(await r.json());
    // Las de prueba cuentan solo donde el webhook también las acepta.
    const conPruebas = process.env.REVENUECAT_ACCEPT_SANDBOX === "1";
    const viva = Object.entries(subscriber.subscriptions).find(
      ([producto, s]) =>
        TIENDAS[p.plataforma].includes(s.store.toLowerCase()) &&
        planDeProducto(producto) === p.plan &&
        (conPruebas || !s.is_sandbox) &&
        s.expires_date != null &&
        Date.parse(s.expires_date) > Date.now() &&
        !s.unsubscribe_detected_at &&
        !s.billing_issues_detected_at &&
        !s.refunded_at &&
        !s.auto_resume_date &&
        s.ownership_type !== "FAMILY_SHARED",
    )?.[1];
    return viva ? { enPrueba: viva.period_type?.toLowerCase() === "trial" } : null;
  } catch (err) {
    logger.warn("revenuecat: no se pudo confirmar la renovación", {
      message: err instanceof Error ? err.name : "?",
    });
    return null;
  }
}
