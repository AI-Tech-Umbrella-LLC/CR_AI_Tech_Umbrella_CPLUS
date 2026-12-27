"use client";

import dynamic from "next/dynamic";

import type { EstadoPermisoIA } from "@/lib/ai/permiso/version";

import { NOMBRE_INTERRUPTOR_IA, useInterruptorIA } from "./use-interruptor-ia";

const HojaPermisoIA = dynamic(() => import("./hoja-permiso-ia").then((m) => m.HojaPermisoIA), {
  ssr: false,
});

/** Configuración de la web: dar o retirar el permiso de la IA. */
export function AjustePermisoIA({ estado, nota }: { estado: EstadoPermisoIA; nota: string }) {
  const ia = useInterruptorIA(estado, nota);
  return (
    <div>
      <div className="notif">
        <div>
          <div className="nt">{NOMBRE_INTERRUPTOR_IA}</div>
          <div className="nd">{ia.nota}</div>
        </div>
        <label className="sw-toggle">
          <input
            type="checkbox"
            checked={ia.prendido}
            aria-busy={ia.guardando}
            aria-label={NOMBRE_INTERRUPTOR_IA}
            onChange={(e) => void ia.cambiar(e.target.checked)}
          />
          <span className="tr" />
        </label>
      </div>
      {ia.error ? <p role="alert">{ia.error}</p> : null}
      {ia.pidiendo ? (
        // Cerrar la ventana sin decidir deja todo como estaba.
        <HojaPermisoIA alCerrar={(permitio) => (permitio ? ia.alDecidir(true) : ia.cerrar())} />
      ) : null}
    </div>
  );
}
