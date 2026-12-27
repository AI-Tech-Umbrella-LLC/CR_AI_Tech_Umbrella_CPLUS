"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

import type { FiltroDeMovimientos } from "../../lib/flujo-transacciones-v2";
import type { PagosDeLaPantalla } from "../../lib/pagos-por-revisar-datos";

/**
 * La tarjeta, el grupo y la hoja de los pagos por revisar van en su propio trozo de JS: la mayoría
 * de las veces no hay ninguno, y Hoy y Transacciones no tienen por qué cargarlos al arrancar.
 */
const PagosPorRevisarV2 = dynamic(() =>
  import("./pagos-por-revisar-v2").then((m) => m.PagosPorRevisarV2),
);

export type PropsDePagosV2 = PagosDeLaPantalla & {
  /** Hoy muestra una tarjeta con el más reciente; Transacciones, un grupo con todos. */
  lugar: "hoy" | "transacciones";
  /** El día de hoy del usuario, `YYYY-MM-DD`. */
  hoyISO: string;
  /** El buscador y las píldoras de Transacciones: el grupo los respeta. */
  criterio?: { filtro: FiltroDeMovimientos; texto: string };
};

/**
 * Los pagos que llegaron solos y esperan a la persona. Sin pagos no pinta ni trae nada. Una vez que
 * hubo uno queda montado aunque se resuelva el último: el aviso «Listo, quedó en…» vive acá adentro.
 */
export function PagosV2(props: PropsDePagosV2) {
  const hay = props.pagos.length > 0;
  const [hubo, setHubo] = useState(hay);
  if (hay && !hubo) setHubo(true);
  return hay || hubo ? <PagosPorRevisarV2 {...props} /> : null;
}
