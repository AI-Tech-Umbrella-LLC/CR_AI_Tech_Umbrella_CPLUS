"use client";

import dynamic from "next/dynamic";

import {
  NOMBRE_INTERRUPTOR_IA,
  useInterruptorIA,
} from "@/components/ai/permiso-ia/use-interruptor-ia";
import type { EstadoPermisoIA } from "@/lib/ai/permiso/version";

import { FilaConInterruptor } from "./fila-con-interruptor-v2";
import { HojaV2 } from "./hoja-v2";

// Aparte: solo la baja quien va a permitir la IA.
const PermisoIA = dynamic(
  () => import("@/components/ai/permiso-ia/permiso-ia").then((m) => m.PermisoIA),
  { ssr: false },
);

/** Cuenta: dar o retirar el permiso de la IA de Google. */
export function PermisoIADeCuentaV2({ estado, nota }: { estado: EstadoPermisoIA; nota: string }) {
  const ia = useInterruptorIA(estado, nota);
  return (
    <>
      <div className="mk-rows">
        <FilaConInterruptor
          nombre={NOMBRE_INTERRUPTOR_IA}
          nota={ia.nota}
          prendido={ia.prendido}
          alCambiar={(prender) => void ia.cambiar(prender)}
        />
      </div>
      {ia.error ? (
        <p className="mk-note mk-tn" role="alert">
          {ia.error}
        </p>
      ) : null}
      <HojaV2 abierta={ia.pidiendo} titulo="Antes de usar la IA" alCerrar={ia.cerrar}>
        {ia.yaSePidio ? <PermisoIA piel="mk" conTitulo={false} alDecidir={ia.alDecidir} /> : null}
      </HojaV2>
    </>
  );
}
