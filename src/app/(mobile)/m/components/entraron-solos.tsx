"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

import type { RegistradoSolo } from "@/modules/financial-base/services/registro-solo-service";

import { useToast } from "./form-kit/toast";

/**
 * «Entraron solos» se carga aparte: casi nunca hay filas, y /m/transacciones está al borde de su
 * tope de peso.
 */
const EnV2 = dynamic(() => import("./v2/entraron-solos-v2").then((m) => m.EntraronSolosV2));
const EnLaAnterior = dynamic(() =>
  import("@/modules/financial-base/components/v2/entraron-solos-card").then(
    (m) => m.EntraronSolosPlegada,
  ),
);

export function EntraronSolos({ filas, v2 = false }: { filas: RegistradoSolo[]; v2?: boolean }) {
  const toast = useToast();
  // Al deshacer la última, la lista vuelve vacía del servidor: sigue montada para que se lea el aviso.
  const [montada, setMontada] = useState(filas.length > 0);
  if (filas.length > 0 && !montada) setMontada(true);
  if (!montada) return null;
  if (v2) return <EnV2 filas={filas} />;
  return (
    <EnLaAnterior
      filas={filas}
      piel="m"
      avisar={(texto, tono) => toast.show(texto, tono === "mal" ? "error" : "success")}
    />
  );
}
