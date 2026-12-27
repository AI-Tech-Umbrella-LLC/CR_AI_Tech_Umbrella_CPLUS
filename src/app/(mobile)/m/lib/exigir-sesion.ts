/**
 * La sesión, ANTES de cargar una página de `/m`.
 *
 * Next renderiza el layout y la página a la vez: el redirect del layout de `(app)` no frena a la
 * página, que sin esto lanza sus lecturas —y las tasas de cambio, que salen a proveedores
 * externos— para una visita que ya se fue a la entrada. Se llama antes de la primera lectura.
 *
 * La misma regla y el mismo destino que ese layout: sin sesión a `/m/login`, salvo en el modo demo.
 */
import "server-only";

import { redirect } from "next/navigation";

import { getUser } from "@/lib/auth/session";

export async function exigirSesionMovil(): Promise<void> {
  if (process.env.MOBILE_DEMO_PREVIEW === "1") return;
  if (!(await getUser())) redirect("/m/login");
}
