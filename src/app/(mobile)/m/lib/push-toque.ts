/**
 * Adónde lleva tocar un aviso push. Puro.
 *
 * La ruta viene en `notification.data.ruta`, la pone el servidor y viaja por FCM o APNs: se trata
 * como desconocida. Solo se navega si pasa `safeInternalPath` Y queda dentro de la app (`/m` o
 * `/m/…`). Cualquier otra cosa —un enlace afuera, `//host`, una ruta de la web— no navega: la app
 * se abre donde estaba.
 */
import { safeInternalPath } from "@/lib/security/safe-redirect";

export function rutaDelToque(accion: unknown): string | null {
  const ruta = (accion as { notification?: { data?: { ruta?: unknown } } } | null)?.notification
    ?.data?.ruta;
  const segura = safeInternalPath(ruta, "");
  if (!segura) return null;
  const camino = segura.split(/[?#]/, 1)[0] ?? "";
  return camino === "/m" || camino.startsWith("/m/") ? segura : null;
}
