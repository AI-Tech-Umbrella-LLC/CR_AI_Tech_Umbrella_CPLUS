import { redirect } from "next/navigation";
import { PagoRecibido } from "@/components/marketing/v3/empezar-recibido";
import { getUser } from "@/lib/auth/session";
import { getClientEnv } from "@/lib/env";
import { hrefOferta, hrefPagarOfertaVista, ofertaAntesDePagar } from "@/lib/planes/oferta-web";
import { planDestacado } from "@/lib/planes/vitrina";
import { esPeriodo, esPlanEnVenta, type PaidPlan, type Periodo } from "@/lib/plan";
import { tiersV2Enabled } from "@/lib/flags";
import { getEstadoSuscripcion } from "@/modules/account/services/subscription-service";
import { crearCheckout } from "@/modules/account/services/checkout-service";

export const dynamic = "force-dynamic";

function esPlanDePago(v: string | undefined): v is PaidPlan {
  return esPlanEnVenta(v, tiersV2Enabled());
}

/**
 * Paso 2 de 3: abrir el pago. Decide y redirige; solo tiene interfaz el último caso.
 *
 * Es UNA sola puerta hacia Stripe para tres caminos distintos — el alta con
 * contraseña, el alta con Google (que vuelve acá por `next`) y «Reanudar pago»
 * de quien abandonó el checkout— para que la regla de «¿esta persona debe ir a
 * pagar?» viva en un solo lugar:
 *
 *  · sin sesión → a /empezar con el plan, que es donde se crea la cuenta;
 *  · con plan vivo → al panel: no se le abre otro checkout a quien ya paga
 *    (docs.stripe.com/payments/checkout/limit-subscriptions);
 *  · con suscripción de tienda (App Store / Google Play) → al panel, aunque el plan
 *    todavía no se haya aplicado: esa cuenta paga en la app, no acá;
 *  · sin plan y con un plan de arriba para ofrecer (Essential, Essential+) → a /empezar/mejorar,
 *    una sola vez: sus dos botones vuelven acá con `oferta=vista`;
 *  · sin plan → checkout con `origen: "empezar"`, que vuelve a /bienvenida con
 *    el `session_id`;
 *  · sin plan en nuestra base, pero con una suscripción viva en Stripe → el pago ya está hecho.
 *    `crearCheckout` no abre otro y pone la cuenta al día: al panel. Si no se pudo guardar, se
 *    muestra «Recibimos tu pago» acá mismo; nunca se la devuelve a /empezar.
 *
 * El período viaja tal cual hasta el checkout (mensual si no viene). Si ese período no tiene
 * precio en Stripe, vuelve a /empezar con `error=precio`: nunca se abre el pago de otro período.
 */
export default async function PagarPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; periodo?: string; oferta?: string }>;
}) {
  const { plan, periodo, oferta } = await searchParams;
  // Sin plan elegido, el recomendado: el mismo que preseleccionan las pantallas.
  const elegido: PaidPlan = esPlanDePago(plan) ? plan : planDestacado(tiersV2Enabled());
  const cada: Periodo = esPeriodo(periodo) ? periodo : "mensual";
  const volver = `/empezar?plan=${elegido}&periodo=${cada}`;

  const user = await getUser();
  if (!user) redirect(volver);

  const estado = await getEstadoSuscripcion(user.id);
  if (estado.plan !== "ninguno" || estado.origen === "store") redirect("/dashboard");

  if (oferta !== "vista" && ofertaAntesDePagar(elegido, tiersV2Enabled())) {
    redirect(hrefOferta(elegido, cada));
  }

  const r = await crearCheckout({
    userId: user.id,
    email: user.email ?? null,
    plan: elegido,
    periodo: cada,
    yaUsoPrueba: estado.finDePrueba != null,
    baseUrl: getClientEnv().NEXT_PUBLIC_APP_URL,
    origen: "empezar",
  });

  if (r.motivo === "ya_suscrito") {
    const alDia = await getEstadoSuscripcion(user.id).then(
      (e) => e.plan !== "ninguno",
      () => false,
    );
    if (alDia) redirect("/dashboard");
    return <PagoRecibido actualizar={hrefPagarOfertaVista(elegido, cada)} />;
  }
  if (r.motivo === "precio_no_disponible") redirect(`${volver}&error=precio`);
  if (!r.ok || !r.url) redirect(`${volver}&error=pago`);
  redirect(r.url);
}
