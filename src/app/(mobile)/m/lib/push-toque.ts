/**
 * Qué trae el toque sobre un aviso push: adónde lleva y qué aviso era. Puro.
 *
 * La ruta viene en `notification.data.ruta`, la pone el servidor y viaja por FCM o APNs: se trata
 * como desconocida. Solo se navega si pasa `safeInternalPath` Y queda dentro de la app (`/m` o
 * `/m/…`). Cualquier otra cosa —un enlace afuera, `//host`, una ruta de la web— no navega: la app
 * se abre donde estaba.
 */
import { safeInternalPath } from "@/lib/security/safe-redirect";

type Toque = { notification?: { data?: { ruta?: unknown; tipo?: unknown } | null } } | null;

export function rutaDelToque(accion: unknown): string | null {
  const ruta = (accion as Toque)?.notification?.data?.ruta;
  const segura = safeInternalPath(ruta, "");
  if (!segura) return null;
  const camino = segura.split(/[?#]/, 1)[0] ?? "";
  return camino === "/m" || camino.startsWith("/m/") ? segura : null;
}

/** El tipo del aviso (`notification.data.tipo`), si es texto. La lista blanca está en el servidor. */
export function tipoDelToque(accion: unknown): string | null {
  const tipo = (accion as Toque)?.notification?.data?.tipo;
  return typeof tipo === "string" && tipo ? tipo : null;
}
