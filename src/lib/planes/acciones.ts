"use server";

import { redirect } from "next/navigation";
import { tiersV2Enabled } from "@/lib/flags";
import { logger } from "@/lib/logger";
import { esPeriodo, esPlanEnVenta, type Periodo } from "@/lib/plan";
import { hrefPagarOfertaVista, ofertaAntesDePagar } from "@/lib/planes/oferta-web";

/**
 * La respuesta a la oferta de /empezar/mejorar. Es una acción del servidor y no un <form> nativo
 * porque el camino termina en Stripe y la CSP lleva `form-action 'self'` (ver reanudarPagoAction).
 *
 * El plan ofrecido se calcula acá, no viaja en el formulario. Solo «aceptada» sube de plan:
 * cualquier otra cosa sigue con el plan y el período que la persona ya había elegido.
 */
export async function responderOfertaAction(formData: FormData): Promise<void> {
  const v2 = tiersV2Enabled();
  const de = formData.get("de");
  if (!esPlanEnVenta(de, v2)) redirect("/empezar");

  const elegido = formData.get("periodoElegido");
  const periodoElegido: Periodo = esPeriodo(elegido) ? elegido : "mensual";
  const a = ofertaAntesDePagar(de, v2);
  if (!a) redirect(hrefPagarOfertaVista(de, periodoElegido));

  const aceptada = formData.get("resultado") === "aceptada";
  logger.info("oferta al pagar", { de, a, resultado: aceptada ? "aceptada" : "rechazada" });
  if (!aceptada) redirect(hrefPagarOfertaVista(de, periodoElegido));

  // Con Pro se elige cómo pagarlo en esta pantalla; con Essential+ no viaja y vale el ya elegido.
  const periodo = formData.get("periodo");
  redirect(hrefPagarOfertaVista(a, esPeriodo(periodo) ? periodo : periodoElegido));
}
