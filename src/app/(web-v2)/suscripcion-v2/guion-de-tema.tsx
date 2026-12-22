"use client";

import { themeInitScript } from "@/components/layout/theme-provider";

/**
 * El script del layout raíz solo sigue al sistema en `/m`; acá se corrige antes de pintar, o la
 * pantalla saldría clara entre dos oscuras. De cliente porque `themeInitScript` vive en un módulo
 * de cliente y el servidor no puede llamarla; el script sale igual en el HTML inicial.
 */
export function GuionDeTema() {
  return <script dangerouslySetInnerHTML={{ __html: themeInitScript("system") }} />;
}
