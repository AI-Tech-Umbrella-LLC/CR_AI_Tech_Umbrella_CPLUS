"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

import type { BancoCallado } from "@/modules/financial-base/services/correo-callado-service";

/** Se carga aparte: casi nunca hay de qué avisar, y /m/transacciones está al borde de su tope. */
const Tarjeta = dynamic(() =>
  import("@/modules/financial-base/components/v2/correo-callado-card").then(
    (m) => m.CorreoCalladoCard,
  ),
);

export function CorreoCallado({ bancos, piel }: { bancos: BancoCallado[]; piel: "m" | "v2" }) {
  // Al cerrar el último, la lista vuelve vacía del servidor: sigue montada para no perder el foco.
  const [montada, setMontada] = useState(bancos.length > 0);
  if (bancos.length > 0 && !montada) setMontada(true);
  return montada ? <Tarjeta bancos={bancos} piel={piel} /> : null;
}
