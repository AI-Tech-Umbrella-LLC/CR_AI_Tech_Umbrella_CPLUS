"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { decidirPermisoIAAction } from "@/lib/ai/permiso/actions";
import { PERMISO_IA_VERSION, notaDelPermiso, type EstadoPermisoIA } from "@/lib/ai/permiso/version";

/** El nombre de la fila en las tres pantallas de Configuración. */
export const NOMBRE_INTERRUPTOR_IA = "Permitir la IA de Google";

/**
 * El interruptor de la IA, igual en la web y en /m; cada piel dibuja el suyo.
 *
 *  - Prenderlo NO alcanza para permitir: abre la pantalla que dice qué se manda, y ahí se decide.
 *  - Apagarlo retira el permiso en el momento, sin otra pregunta: el siguiente envío ya no sale.
 */
export function useInterruptorIA(estado: EstadoPermisoIA, notaDelServidor: string) {
  const router = useRouter();
  const [prendido, setPrendido] = useState(estado === "permitido");
  const [pidiendo, setPidiendo] = useState(false);
  // Queda montada después de la primera vez: si no, la hoja se vaciaba mientras baja.
  const [yaSePidio, setYaSePidio] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // La página se vuelve a leer después de cada cambio: manda lo que diga el servidor.
  useEffect(() => setPrendido(estado === "permitido"), [estado]);

  const cambiar = async (prender: boolean) => {
    if (guardando) return;
    setError(null);
    if (prender) {
      setYaSePidio(true);
      return setPidiendo(true);
    }
    setGuardando(true);
    const r = await decidirPermisoIAAction("retirado", PERMISO_IA_VERSION).catch(() => ({
      ok: false,
    }));
    setGuardando(false);
    // Nunca se muestra apagado si no quedó guardado: seguiría mandando.
    if (!r.ok) return setError("No pudimos apagarla. Sigue permitida: probá de nuevo.");
    setPrendido(false);
    router.refresh();
  };

  const alDecidir = (permitio: boolean) => {
    setPidiendo(false);
    setPrendido(permitio);
    router.refresh();
  };

  // Entre el cambio y la relectura de la página, la nota dice lo que muestra el interruptor.
  const nota =
    prendido === (estado === "permitido")
      ? notaDelServidor
      : notaDelPermiso({ estado: prendido ? "permitido" : "apagado", desde: null });

  return {
    prendido,
    nota,
    pidiendo,
    yaSePidio,
    guardando,
    error,
    cambiar,
    alDecidir,
    cerrar: () => setPidiendo(false),
  };
}
