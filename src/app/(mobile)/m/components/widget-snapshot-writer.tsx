"use client";

/**
 * Escribe el snapshot del widget en cada carga de sesión del móvil. Sin UI (devuelve null).
 * Solo dentro de la app nativa: pide las métricas a GET /api/widget (reusa getRichLifeSummary)
 * y las manda al puente `WidgetBridge`. En la web es no-op.
 *
 * Por GET y no con una acción de servidor: ver `lectura-propia.ts`.
 */
import { useEffect } from "react";

import { leerPropio } from "@/lib/lectura-propia";
import type { WidgetSnapshot } from "@/modules/rich-life/types";

import { isNativeApp } from "../lib/app-lock";
import { writeWidgetSnapshot } from "../lib/widget-snapshot";

export function WidgetSnapshotWriter() {
  useEffect(() => {
    if (!isNativeApp()) return;
    leerPropio<WidgetSnapshot>("/api/widget")
      .then((foto) => (foto ? writeWidgetSnapshot(foto) : undefined))
      .catch(() => {
        // Sin red queda la foto anterior.
      });
  }, []);
  return null;
}
