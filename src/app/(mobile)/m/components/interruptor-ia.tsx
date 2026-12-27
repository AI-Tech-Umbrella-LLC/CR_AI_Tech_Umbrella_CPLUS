"use client";

import type { EstadoPermisoIA } from "@/lib/ai/permiso/version";

import { PermisoIARow } from "../(app)/perfil/permiso-ia-row";
import { PermisoIADeCuentaV2 } from "./v2/permiso-ia-de-cuenta-v2";

/** Dar o retirar el permiso de la IA, con la piel de cada una de las dos pantallas de Cuenta. */
export default function InterruptorIA({
  piel,
  ...fila
}: {
  piel: "mk" | "movil";
  estado: EstadoPermisoIA;
  nota: string;
}) {
  return piel === "mk" ? <PermisoIADeCuentaV2 {...fila} /> : <PermisoIARow {...fila} />;
}
