"use client";

import dynamic from "next/dynamic";

/**
 * Día de pago (H-08) en Flujo · Ingresos, cargado aparte. Este archivo existe porque la separación
 * solo ocurre desde un componente de cliente: con `dynamic()` en la página, que es de servidor, todo
 * entraba en el arranque de la ruta (medido: 2,7 kB más).
 */
export const IngresosParaRepartir = dynamic(() =>
  import("./ingresos-para-repartir-v2").then((m) => m.IngresosParaRepartirV2),
);
