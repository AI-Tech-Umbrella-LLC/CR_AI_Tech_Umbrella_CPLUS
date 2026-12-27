"use client";

import dynamic from "next/dynamic";

/**
 * Las fuentes de la pantalla anterior («Administrar fuentes»), cargadas aparte: Flujo · Ingresos v2
 * no las usa, y pesaban en su arranque. El servidor las sigue pintando igual.
 */
export const IncomeManager = dynamic(() => import("./income-manager").then((m) => m.IncomeManager));
