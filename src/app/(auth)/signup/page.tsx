import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { GoogleButton } from "@/components/auth/google-button";
import { SignupForm } from "@/components/auth/signup-form";
import { esPlanEnVenta, PLAN_LABEL, PLAN_PRICE_USD, TRIAL_DAYS, type PaidPlan } from "@/lib/plan";
import { tiersV2Enabled } from "@/lib/flags";
import { isValidReferralCode } from "@/lib/referrals/code";
import { PieLegal } from "@/components/legal/pie-legal";

export const metadata = { title: "Crear cuenta — CARTERA+" };

function esPlanDePago(v: string | undefined): v is PaidPlan {
  return esPlanEnVenta(v, tiersV2Enabled());
}

/**
 * Registro. Acepta `?plan=` para no perder el plan que la persona eligió en la
 * landing: viaja hasta el pago pasando por la confirmación de correo.
 *
 * El orden es cuenta → tarjeta, no al revés. Cobrar antes de que exista la
 * cuenta deja pagos huérfanos —plata cobrada sin cuenta a la que asociarla— y
 * ni siquiera ahorra un paso: Stripe recoge el correo pero no puede crear una
 * contraseña, así que la segunda pantalla existe igual, solo que después del
 * dinero, que es donde más gente se cae.
 *
 * El enlace de quien refiere (`?ref=CODE`) sigue de largo a /empezar, donde están los planes y el
 * precio con código. El middleware ya dejó el código en la cookie `ca_ref` en esta misma respuesta.
 * El enlace compartido no cambia: los que ya circulan y los QR impresos siguen sirviendo, y la app
 * no muestra una dirección de compra (Apple 3.1.1). Con `next` manda la invitación al hogar.
 */
export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; next?: string; plan?: string; ref?: string }>;
}) {
  const { email, next, plan, ref } = await searchParams;
  const elegido = esPlanDePago(plan) ? plan : null;

  if (!next && isValidReferralCode(ref))
    redirect(elegido ? `/empezar?plan=${elegido}` : "/empezar");

  // Adónde va la persona al confirmar el correo. Con plan elegido, directo a
  // pagar ese plan; sin plan, al selector, que es lo que ya hacía el muro.
  const destino = next ?? (elegido ? `/suscripcion?plan=${elegido}` : undefined);

  const loginHref = destino ? `/login?next=${encodeURIComponent(destino)}` : "/login";

  return (
    <AuthShell
      titleHTML='Construye tu <span class="it">Rich Life</span>'
      subtitle="Crea tu cuenta y empieza a ordenar, hacer crecer y proteger tu dinero con un asesor con IA."
      footer={
        <>
          ¿Ya tienes cuenta? <Link href={loginHref}>Inicia sesión</Link>
        </>
      }
    >
      {elegido ? (
        <p className="auth-plan">
          Empezás con <strong>{PLAN_LABEL[elegido]}</strong> · ${PLAN_PRICE_USD[elegido].mensual}
          /mes · {TRIAL_DAYS} días sin cobro
        </p>
      ) : null}
      <GoogleButton next={destino} />
      <div className="auth-divider">o con tu correo</div>
      <SignupForm defaultEmail={email} next={destino} />
      <PieLegal
        style={{ textAlign: "center", marginTop: 18, fontSize: 12, lineHeight: 1.5, opacity: 0.75 }}
      />
    </AuthShell>
  );
}
