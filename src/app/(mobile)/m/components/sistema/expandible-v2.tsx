"use client";

import "../../sistema-v2.css";
import { useId, useState, type ReactNode } from "react";

/**
 * Contenido que se expande (Experience 2.0, M5 · paso 15, doc 21). El botón dice si está abierto
 * (`aria-expanded`) y qué controla; el cuerpo crece de 0 a su altura con `--mov-expandir` y, cerrado,
 * queda `inert`: no se enfoca ni lo lee el lector de pantalla. Con «Reducir movimiento» abre de una vez.
 */
export function ExpandibleV2({
  titulo,
  abiertoAlInicio = false,
  children,
}: {
  titulo: string;
  abiertoAlInicio?: boolean;
  children: ReactNode;
}) {
  const [abierto, setAbierto] = useState(abiertoAlInicio);
  const id = useId();
  return (
    <div className="mks-expandible" data-abierto={abierto || undefined}>
      <button
        type="button"
        className="mks-expandible-cabeza"
        aria-expanded={abierto}
        aria-controls={id}
        onClick={() => setAbierto(!abierto)}
      >
        <span>{titulo}</span>
        <svg className="mk-ic mk-s" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <div id={id} className="mks-expandible-cuerpo" inert={!abierto}>
        <div>{children}</div>
      </div>
    </div>
  );
}
