import { redirect } from "next/navigation";
import { EmpezarMejorar } from "@/components/marketing/v3/empezar-mejorar";
import { getUser } from "@/lib/auth/session";
import { tiersV2Enabled } from "@/lib/flags";
import { esPeriodo, esPlanEnVenta, type PaidPlan, type Periodo } from "@/lib/plan";
import { hrefPagarOfertaVista, ofertaAntesDePagar } from "@/lib/planes/oferta-web";
import { planDestacado } from "@/lib/planes/vitrina";
import { referidoVigente } from "@/lib/referrals/aplicar";
import { attributeReferralFromCookie } from "@/lib/referrals/service";
import { fechaPrimerCobro } from "@/modules/account/services/checkout-service";
import { getEstadoSuscripcion } from "@/modules/account/services/subscription-service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Antes de pagar — CARTERA+",
  robots: { index: false },
};

/**
 * Entre el plan elegido y el pago: una sola oferta, un escalón arriba. Llega acá quien
 * /empezar/pagar manda (Essential o Essential+, con la bandera encendida) y los dos botones
 * vuelven a esa puerta con `oferta=vista`. Las mismas reglas de entrada que ella: sin sesión, a
 * /empezar; con plan vivo o suscripción de tienda, al panel; sin oferta para ese plan, al pago.
 */
export default async function MejorarPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; periodo?: string }>;
}) {
  const { plan, periodo } = await searchParams;
  const v2 = tiersV2Enabled();
  const elegido: PaidPlan = esPlanEnVenta(plan, v2) ? plan : planDestacado(v2);
  const cada: Periodo = esPeriodo(periodo) ? periodo : "mensual";

  const user = await getUser();
  if (!user) redirect(`/empezar?plan=${elegido}&periodo=${cada}`);

  const estado = await getEstadoSuscripcion(user.id);
  if (estado.plan !== "ninguno" || estado.origen === "store") redirect("/dashboard");

  const ofertado = ofertaAntesDePagar(elegido, v2);
  if (!ofertado) redirect(hrefPagarOfertaVista(elegido, cada));

  // Los mismos dos pasos, en el mismo orden, que el checkout antes de elegir el precio: la cookie
  // `ca_ref` se convierte en referido y manda el estado de esa fila. Mirar solo si la cookie es
  // válida no alcanza: con un referido anulado, acá se vería el descuento y Stripe cobraría lista.
  await attributeReferralFromCookie();
  const conCodigo = await referidoVigente(user.id);

  return (
    <EmpezarMejorar
      elegido={elegido}
      ofertado={ofertado}
      periodo={cada}
      conCodigo={conCodigo}
      fechaCobro={fechaPrimerCobro()}
      yaUsoPrueba={estado.finDePrueba != null}
    />
  );
}
