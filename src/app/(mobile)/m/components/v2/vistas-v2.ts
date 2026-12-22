import { NUCLEOS } from "@/lib/constants/nav-v2";

import { RUTA_SOLO_V2 } from "../../lib/rutas-solo-v2";
import type { VistaV2 } from "./pantalla-v2";

/**
 * Las vistas de un núcleo para la subnavegación `seg` del mockup («Panel · Acciones · Progreso»),
 * tomadas del mismo modelo de navegación que la barra inferior: una pestaña que todavía no tiene
 * ruta móvil no se ofrece.
 */
export function vistasDe(nucleoId: string, activaId: string): VistaV2[] {
  const nucleo = NUCLEOS.find((n) => n.id === nucleoId);
  if (!nucleo) return [];
  return nucleo.tabs.flatMap((t) =>
    t.hrefM
      ? [
          {
            // Una vista con pantalla propia solo en el shell v2 (Fondos) va a esa pantalla.
            href: RUTA_SOLO_V2[`${nucleoId}:${t.id}`] ?? t.hrefM,
            etiqueta: ETIQUETA_DEL_MOCKUP[`${nucleoId}:${t.id}`] ?? t.name,
            activa: t.id === activaId,
            ...(t.requiere === "crecimiento" ? { requiereCrecimiento: true as const } : {}),
          },
        ]
      : [],
  );
}

/**
 * Donde el mockup nombra una vista distinto que la navegación de la web, manda el mockup: en el
 * teléfono no cabe «Gastos y sobres» junto a las otras cuatro.
 */
export const ETIQUETA_DEL_MOCKUP: Record<string, string> = {
  "flujo:gastos": "Gastos",
};
