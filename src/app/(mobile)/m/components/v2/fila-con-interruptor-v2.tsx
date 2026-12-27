"use client";

import type { ReactNode } from "react";

/** Una fila con su interruptor (`sw` del mockup). */
export function FilaConInterruptor({
  nombre,
  nota,
  ayuda,
  prendido,
  quieto = false,
  alCambiar,
}: {
  nombre: string;
  nota?: string;
  /** El «?» junto al nombre. */
  ayuda?: ReactNode;
  prendido: boolean;
  /** No se puede tocar: mientras guarda, o donde no aplica. */
  quieto?: boolean;
  alCambiar: (prendido: boolean) => void;
}) {
  return (
    <div className="mk-row">
      <div className="mk-t">
        <b>
          {nombre}
          {ayuda ? <> {ayuda}</> : null}
        </b>
        {nota ? <span>{nota}</span> : null}
      </div>
      <button
        type="button"
        className={prendido ? "mk-sw" : "mk-sw mk-off"}
        aria-label={nombre}
        aria-pressed={prendido}
        disabled={quieto}
        onClick={() => alCambiar(!prendido)}
      />
    </div>
  );
}
