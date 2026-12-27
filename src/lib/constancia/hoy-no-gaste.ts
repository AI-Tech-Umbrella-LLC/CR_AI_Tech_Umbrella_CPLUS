import "server-only";

import { getUser } from "@/lib/auth/session";
import { recordProductEvent } from "@/lib/product-events";
import { revalidarRuta } from "@/lib/revalidation/rutas-espejo";
import { userToday } from "@/lib/time/user-time";

/**
 * «Hoy no gasté» con la constancia encendida: el mismo evento de siempre, pero escrito ANTES de
 * contestar y no después (`after`). Así Hoy se repinta en la misma respuesta y el chip ya cuenta el
 * día, sin que el cliente tenga que enterarse de nada.
 */
export async function anotarHoyNoGaste(): Promise<void> {
  const user = await getUser();
  if (!user) return;
  await recordProductEvent(user.id, await userToday(), {
    kind: "aviso_respondido",
    aviso: "registro_diario",
    respuesta: "descartar",
  });
  revalidarRuta("/dashboard"); // el espejo agrega /m, que es donde vive el chip
}
