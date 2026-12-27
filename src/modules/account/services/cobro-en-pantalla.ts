import "server-only";

/**
 * Con qué precio cobra `/suscripcion` a esta cuenta, para que las tarjetas digan lo mismo que
 * después cobra Stripe. Sigue los pasos de `elegirPlanAction`:
 *
 *  · Paga por la web: el cambio conserva el período de SU suscripción (`cambiarPlanStripe`).
 *  · No paga, o su suscripción ya no da acceso: se abre un checkout, que es mensual.
 *  · El código de referido lo decide `conCodigoDeReferido`, la misma regla que cobra.
 *  · Paga en la tienda: la página no muestra precios, así que no se lee nada.
 */
import { periodoDeSuscripcion, planDeSuscripcion, suscripcionDaAcceso } from "@/lib/billing/stripe";
import { errorDetail } from "@/lib/errors";
import { tiersV2Enabled } from "@/lib/flags";
import { logger } from "@/lib/logger";
import { planesEnVenta } from "@/lib/plan";
import { COBRO_DE_LISTA, type CobroEnPantalla } from "@/lib/planes/vitrina";
import { conCodigoDeReferido } from "@/modules/account/services/checkout-service";
import { leerSuscripcionStripe } from "@/modules/account/services/subscription-detail";
import type { EstadoSuscripcion } from "@/modules/account/services/subscription-service";

/** Si Stripe no responde no se sabe el período: la página abre igual, con el precio de lista. */
export async function getCobroEnPantalla(
  userId: string,
  e: Pick<EstadoSuscripcion, "plan" | "origen" | "stripeSubscriptionId">,
): Promise<CobroEnPantalla> {
  if (e.origen === "store") return COBRO_DE_LISTA;
  try {
    const [sub, conCodigo] = await Promise.all([
      e.origen === "stripe" && e.stripeSubscriptionId
        ? leerSuscripcionStripe(e.stripeSubscriptionId)
        : null,
      // Depende de la cuenta: vale igual para todos los planes a la venta.
      conCodigoDeReferido(userId, planesEnVenta(tiersV2Enabled())[0]!),
    ]);
    if (!sub || !suscripcionDaAcceso(sub.status)) return { ...COBRO_DE_LISTA, conCodigo };

    // El plan que ya tiene puede ir con otro precio que el de un cambio (entró sin código, o se lo
    // anularon después). Con una bajada programada, Stripe ya tiene el precio del plan que sigue.
    const centavos =
      planDeSuscripcion(sub) === e.plan ? sub.items.data[0]?.price.unit_amount : null;
    return {
      periodo: periodoDeSuscripcion(sub) ?? "mensual",
      conCodigo,
      montoActual: centavos != null ? centavos / 100 : null,
    };
  } catch (err) {
    logger.warn("suscripción: no se pudo leer con qué precio se cobra", {
      message: errorDetail(err),
    });
    return COBRO_DE_LISTA;
  }
}
