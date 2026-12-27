"use client";

import { useCallback, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";

import { estadoPermisoIAAction } from "@/lib/ai/permiso/actions";

// Aparte: quien ya permitió la IA nunca baja esta pantalla.
const HojaPermisoIA = dynamic(() => import("./hoja-permiso-ia").then((m) => m.HojaPermisoIA), {
  ssr: false,
});

/**
 * Para los botones que leen una foto en la web. `pedir()` devuelve `true` si ya hay permiso; si no,
 * abre la pantalla y espera la respuesta. La foto queda en el navegador hasta entonces.
 */
export function usePedirPermisoIA(): [ReactNode, () => Promise<boolean>] {
  const [responder, setResponder] = useState<((permitio: boolean) => void) | null>(null);

  const pedir = useCallback(async () => {
    const estado = await estadoPermisoIAAction().catch(() => "desconocido" as const);
    // Si no se pudo saber, decide el servidor: sin permiso no manda nada y dice por qué.
    if (estado === "permitido" || estado === "desconocido") return true;
    return new Promise<boolean>((resolver) => setResponder(() => resolver));
  }, []);

  const hoja = responder ? (
    <HojaPermisoIA
      alCerrar={(permitio) => {
        setResponder(null);
        responder(permitio);
      }}
    />
  ) : null;
  return [hoja, pedir];
}
