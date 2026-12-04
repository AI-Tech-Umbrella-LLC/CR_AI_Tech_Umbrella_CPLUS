import { NUCLEOS } from "@/lib/constants/nav-v2";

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
    t.hrefM ? [{ href: t.hrefM, etiqueta: t.name, activa: t.id === activaId }] : [],
  );
}
