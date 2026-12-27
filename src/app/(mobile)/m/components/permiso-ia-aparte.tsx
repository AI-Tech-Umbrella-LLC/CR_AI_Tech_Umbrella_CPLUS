"use client";

import dynamic from "next/dynamic";

/**
 * Lo de la IA en `/m/perfil`, cada cosa en su propio archivo de JavaScript: la ruta está al borde de
 * su tope de peso. Las dos llegan pintadas del servidor.
 */
export const InterruptorIA = dynamic(() => import("./interruptor-ia"));
/** «Lo que recuerdo de vos»: solo se ve en «Más opciones de la cuenta». */
export const MemoryPanel = dynamic(() =>
  import("@/components/memory/memory-panel").then((m) => m.MemoryPanel),
);
