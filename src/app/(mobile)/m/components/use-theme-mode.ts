"use client";

import { useSyncExternalStore } from "react";

import type { ThemeMode } from "@/components/layout/theme-provider";

import { alCambiarApariencia, elegirApariencia, leerApariencia } from "../lib/apariencia";

/**
 * La preferencia de apariencia, para los selectores de Cuenta.
 *
 * `mode` es `null` en el servidor y mientras hidrata, porque ahí no hay localStorage: el selector no
 * marca ninguna opción hasta conocer la guardada. Este hook solo lee; quien sigue al teléfono es
 * `AparienciaDelTelefono`, en el layout de `/m`.
 */
export function useThemeMode(): { mode: ThemeMode | null; setMode: (m: ThemeMode) => void } {
  const mode = useSyncExternalStore<ThemeMode | null>(
    alCambiarApariencia,
    leerApariencia,
    () => null,
  );
  return { mode, setMode: elegirApariencia };
}
