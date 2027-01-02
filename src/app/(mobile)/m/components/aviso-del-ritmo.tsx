"use client";

import { usePathname } from "next/navigation";

import { RUTA_SIN_PLAN } from "../lib/android-atras";
import { MobileRhythmNudge } from "./mobile-rhythm-nudge";

/**
 * El aviso del ritmo, menos en la pantalla sin plan: ahí no hay mes que llevar y tapaba los planes.
 * El layout ya no lo monta sin plan, pero no se vuelve a pintar al navegar: a quien le vencía con la
 * app abierta le quedaba montado de antes. Por eso decide la ruta.
 */
export function AvisoDelRitmo() {
  return usePathname() === RUTA_SIN_PLAN ? null : <MobileRhythmNudge />;
}
