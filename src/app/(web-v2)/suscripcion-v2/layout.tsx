import type { Viewport } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";

import MobileRootLayout, { viewport as viewportMovil } from "@/app/(mobile)/m/layout";
import { ArmazonApp } from "@/app/(mobile)/m/components/armazon-app";
import { getUser } from "@/lib/auth/session";
import { webV2Enabled } from "@/lib/flags";
import { can } from "@/lib/plan";

import { GuionDeTema } from "./guion-de-tema";
import { leerPlanEfectivo } from "./plan-efectivo";

/**
 * `/suscripcion` con el armazón de la web v2: el mismo de `/m` (su layout raíz, con sus hojas de
 * estilo, y `ArmazonApp`, con la barra), pero fuera de `/m` porque esta página termina en Stripe.
 * Se llega por la reescritura de `next.config.ts`; ver `src/lib/routing/reescrituras-web-v2.ts`.
 *
 * NO lleva el muro de plan de `/m`: acá es justo a donde viene quien no tiene plan.
 */

// El de `/m` bloquea el zoom porque es un WebView; esto es una página de la web.
export const viewport: Viewport = { ...viewportMovil, maximumScale: 5, userScalable: true };

export default async function SuscripcionV2Layout({ children }: { children: ReactNode }) {
  // Con la bandera apagada esta dirección no existe.
  if (!webV2Enabled()) notFound();
  const user = await getUser();
  if (!user) redirect("/login?next=/suscripcion");
  const plan = await leerPlanEfectivo();

  return (
    <>
      <GuionDeTema />
      <MobileRootLayout>
        <ArmazonApp
          user={user}
          crecimientoBloqueado={plan !== null && !can(plan, "crecimiento")}
          // Sin plan, los cinco núcleos llevan a /m/sin-plan: no se ofrece lo que no abre.
          conBarra={plan !== "ninguno"}
          sinPlan={plan === "ninguno"}
        >
          {children}
        </ArmazonApp>
      </MobileRootLayout>
    </>
  );
}
