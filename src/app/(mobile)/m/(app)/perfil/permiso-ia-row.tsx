"use client";

import { useRef } from "react";
import dynamic from "next/dynamic";

import {
  NOMBRE_INTERRUPTOR_IA,
  useInterruptorIA,
} from "@/components/ai/permiso-ia/use-interruptor-ia";
import type { EstadoPermisoIA } from "@/lib/ai/permiso/version";

import { BottomSheet } from "../../components/form-kit";

const PermisoIA = dynamic(
  () => import("@/components/ai/permiso-ia/permiso-ia").then((m) => m.PermisoIA),
  { ssr: false },
);

/** «Más opciones de la cuenta»: dar o retirar el permiso de la IA, con la piel de esta pantalla. */
export function PermisoIARow({ estado, nota }: { estado: EstadoPermisoIA; nota: string }) {
  const ia = useInterruptorIA(estado, nota);
  // La hoja de esta pantalla no maneja el foco: entra por el permiso y vuelve al interruptor.
  const interruptor = useRef<HTMLInputElement>(null);
  const volver = () => interruptor.current?.focus();
  return (
    <>
      <div className="srow">
        <div style={{ flex: 1 }}>
          <div className="st">{NOMBRE_INTERRUPTOR_IA}</div>
          <div className="ss">{ia.nota}</div>
          {ia.error ? (
            <div className="ss" role="alert">
              {ia.error}
            </div>
          ) : null}
        </div>
        <label className="sw">
          <input
            type="checkbox"
            checked={ia.prendido}
            ref={interruptor}
            aria-busy={ia.guardando}
            aria-label={NOMBRE_INTERRUPTOR_IA}
            onChange={(e) => void ia.cambiar(e.target.checked)}
          />
          <span className="tr" />
        </label>
      </div>
      <BottomSheet
        open={ia.pidiendo}
        onClose={() => {
          ia.cerrar();
          volver();
        }}
        title="Antes de usar la IA"
      >
        <PermisoIA
          piel="movil"
          conTitulo={false}
          enfocar
          alDecidir={(permitio) => {
            ia.alDecidir(permitio);
            volver();
          }}
        />
      </BottomSheet>
    </>
  );
}
