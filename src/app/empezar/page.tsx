import { redirect } from "next/navigation";
import { Empezar } from "@/components/marketing/v3/empezar";
import { getUser } from "@/lib/auth/session";
import { esPeriodo, esPlanEnVenta, type PaidPlan, type Periodo } from "@/lib/plan";
import { tiersV2Enabled } from "@/lib/flags";
import { planDestacado } from "@/lib/planes/vitrina";
import {
  fechaPrimerCobro,
  MENSAJE_PRECIO_NO_DISPONIBLE,
} from "@/modules/account/services/checkout-service";
import { getEstadoSuscripcion } from "@/modules/account/services/subscription-service";
import { codigoEnPantalla } from "@/lib/referrals/codigo-en-pantalla";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Probá 14 días gratis — CARTERA+",
  description:
    "Creá tu cuenta, elegí el plan y registrá la tarjeta. Hoy no pagás nada y podés cancelar cuando querás.",
};

function esPlanDePago(v: string | undefined): v is PaidPlan {
  return esPlanEnVenta(v, tiersV2Enabled());
}

/**
 * Paso 1 de 3: la cuenta y el plan.
 *
 * Es pública (está en PUBLIC_PREFIXES del middleware) pero decide según quién
 * llega:
 *  · sin sesión → el formulario de alta con el plan preseleccionado (`?plan=`,
 *    el destacado si no viene ninguno: es el que la landing recomienda);
 *  · con sesión y plan vivo → al panel, no hay nada que comprar;
 *  · con sesión y sin plan → modo «reanudar»: la cuenta existe, falta pagar.
 *    Es adonde manda el muro del middleware y el `cancel_url` de Stripe.
 *
 * `?periodo=` marca mensual o anual (mensual si no viene). `?error=pago` lo pone
 * /empezar/pagar cuando Stripe no devolvió checkout, y `?error=precio` cuando el período
 * elegido no tiene precio en Stripe.
 *
 * Con los planes nuevos, el formulario suma el campo «Código de referido» y, si hay un código que
 * vale (o la cuenta ya tiene un referido vigente), los precios son los del código: los mismos que
 * después cobra el checkout.
 */
export default async function EmpezarPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; periodo?: string; error?: string; reanudar?: string }>;
}) {
  const { plan, periodo, error, reanudar: volver } = await searchParams;
  const elegido: PaidPlan = esPlanDePago(plan) ? plan : planDestacado(tiersV2Enabled());
  const cada: Periodo = esPeriodo(periodo) ? periodo : "mensual";
  const errorPago = error === "pago";
  const errorPrecio = error === "precio" ? MENSAJE_PRECIO_NO_DISPONIBLE[cada] : null;

  const user = await getUser();
  let reanudar: { email: string; yaUsoPrueba: boolean } | null = null;
  if (user) {
    const estado = await getEstadoSuscripcion(user.id);
    if (estado.plan !== "ninguno") redirect("/dashboard");
    // Quien ya tuvo prueba (canceló, o se le venció) no vuelve a tener 14 días:
    // /empezar/pagar abre el checkout sin trial y el texto tiene que decirlo.
    reanudar = { email: user.email ?? "tu cuenta", yaUsoPrueba: estado.finDePrueba != null };
  } else if (volver) {
    // Quien reanuda ya tiene cuenta (llega del correo, quizá en otro navegador): que entre, en vez
    // de ver el formulario para crear otra.
    const q = new URLSearchParams({ reanudar: "1" });
    if (esPlanDePago(plan)) q.set("plan", plan);
    if (esPeriodo(periodo)) q.set("periodo", periodo);
    redirect(`/login?next=${encodeURIComponent(`/empezar?${q}`)}`);
  }

  // Con la bandera apagada no hay código: /empezar queda igual que antes.
  const codigo = await codigoEnPantalla(user?.id ?? null);

  return (
    <Empezar
      plan={elegido}
      periodo={cada}
      fechaCobro={fechaPrimerCobro()}
      errorPago={errorPago}
      errorPrecio={errorPrecio}
      reanudar={reanudar}
      codigo={tiersV2Enabled() ? codigo : null}
    />
  );
}
