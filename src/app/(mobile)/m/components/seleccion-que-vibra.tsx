"use client";

import { useEffect } from "react";

import { vibrar } from "@/lib/capacitor/haptica";
import { isCapacitor } from "@/lib/capacitor/native";

/**
 * Lo que cuenta como «elegir una opción» (doc 21, M5 · paso 15): una píldora de opciones que
 * todavía no está elegida (`.mk-pl` con `aria-pressed="false"`) o una vista que no es la actual
 * (`.mk-seg`). Tocar la que ya está elegida no elige nada; el interruptor y los botones comunes
 * no son una elección.
 */
export const ELECCION =
  '.mk-pl[aria-pressed="false"]:not(:disabled), .mk-seg a:not([aria-current="page"])';

type ConClosest = { closest(selector: string): ConClosest | null };

/** Si el toque cayó en una elección nueva dentro de `/m` (en ella o en algo que tiene adentro). */
export function esEleccionNueva(objetivo: unknown): boolean {
  if (typeof (objetivo as ConClosest | null)?.closest !== "function") return false;
  const el = (objetivo as ConClosest).closest(ELECCION);
  return el !== null && el.closest(".m-shell") !== null;
}

/**
 * El tic de selección de la app nativa al elegir una píldora o una vista, en todo `/m`: un solo
 * oyente para las píldoras de todas las pantallas, sin tocar cada una. En la web no se monta.
 */
export function SeleccionQueVibra() {
  useEffect(() => {
    if (!isCapacitor()) return;
    const alTocar = (e: MouseEvent) => {
      if (esEleccionNueva(e.target)) vibrar("seleccion");
    };
    document.addEventListener("click", alTocar, true);
    return () => document.removeEventListener("click", alTocar, true);
  }, []);
  return null;
}
