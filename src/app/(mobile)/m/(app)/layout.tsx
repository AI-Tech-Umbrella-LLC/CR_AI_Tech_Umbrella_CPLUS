import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readEffectivePlan } from "@/lib/auth/effective-plan";
import { debeRedirigirSinPlan } from "../lib/plan-guard";
import { ArmazonApp } from "../components/armazon-app";
import { mShellV2Enabled } from "@/lib/flags";
import { can, type Plan } from "@/lib/plan";
import { programarDiaActivo } from "@/lib/product-events";

/**
 * Layout de las pantallas AUTENTICADAS del móvil. Usa la sesión existente
 * (getUser() de @/lib/auth/session, misma cookie que la web) y, si no hay
 * sesión, redirige a /m/login. /m/login queda fuera de este grupo (app), así
 * que no dispara la guarda (evita el bucle de redirección).
 *
 * Acá viven las DEFENSAS (sesión y muro de plan). Lo que se ve alrededor de la pantalla —barra,
 * monedas, zona horaria, avisos— lo monta `ArmazonApp`, que también usa `/suscripcion` en la web v2.
 */
export default async function MobileAppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  // Sin sesión → la puerta de entrada es /m/login (login real reutilizando Supabase).
  // El modo DEMO (datos de ejemplo sin sesión) queda detrás de una bandera DESACTIVADA
  // por defecto: solo se muestra si MOBILE_DEMO_PREVIEW=1 (previsualización opcional).
  const demoAllowed = process.env.MOBILE_DEMO_PREVIEW === "1";
  if (!user && !demoAllowed) redirect("/m/login");

  // Candados de la navegación. Si el plan no se pudo leer, sin candados: el bloqueo lo hace cada
  // página con `tieneCrecimiento()`.
  let crecimientoBloqueado = false;
  let sinPlan = false;

  // Muro de plan del móvil, SEGUNDA defensa: el que manda es el del middleware, que corre en cada
  // navegación (este layout no se re-renderiza al navegar entre sus páginas). Una consulta,
  // best-effort: si falla, NO se bloquea — un muro que se cae encerrando es peor que uno que
  // deja pasar de más.
  if (user) {
    // Plan EFECTIVO (propio o heredado del hogar), de la misma fuente que
    // /api/account/plan: si no, el paywall esperaría un plan que el muro ya ve.
    let plan: Plan | null = null;
    try {
      plan = await readEffectivePlan(await createSupabaseServerClient(), user.id);
    } catch {
      plan = null;
    }
    crecimientoBloqueado = plan !== null && !can(plan, "crecimiento");
    sinPlan = plan === "ninguno";
    // El redirect() va FUERA del try: lanza una excepción de control de Next, y adentro
    // el catch se la comería y la redirección no ocurriría nunca.
    const pathname = (await headers()).get("x-pathname");
    if (debeRedirigirSinPlan(plan, pathname)) redirect("/m/sin-plan");

    // Métrica de hábito: este día cuenta como activo. Sin plan («ninguno») no cuenta: el muro deja
    // pasar a /m/sin-plan y /m/perfil, que cuelgan de este mismo layout, y abrirlas no es usar la
    // app. Con el plan ilegible (null) sí cuenta, igual que al volver (`getRhythmStateAction`).
    // Nunca en modo demo (sin `user`). Después de responder.
    if (plan !== "ninguno") await programarDiaActivo(user.id, "m");
  }

  return (
    <ArmazonApp
      user={user}
      crecimientoBloqueado={crecimientoBloqueado}
      conBarra={mShellV2Enabled()}
      sinPlan={sinPlan}
    >
      {children}
    </ArmazonApp>
  );
}
