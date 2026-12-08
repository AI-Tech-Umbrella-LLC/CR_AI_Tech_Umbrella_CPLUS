"use client";

import { useState, type ReactNode } from "react";

import { HojaV2 } from "./hoja-v2";

/**
 * El «?» del mockup junto a una etiqueta: acá es un botón que abre la explicación en la hoja del
 * mockup. Ocupa lo mismo que el ícono suelto; el área que se toca es más grande que el dibujo.
 */
export function AyudaV2({ titulo, children }: { titulo: string; children: ReactNode }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button
        type="button"
        className="mkv-ayuda"
        aria-label={titulo}
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
      >
        <svg className="mk-ic mk-s" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9.3a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17v.4" />
        </svg>
      </button>
      <HojaV2 abierta={abierta} titulo={titulo} alCerrar={() => setAbierta(false)}>
        <p className="mk-note">{children}</p>
      </HojaV2>
    </>
  );
}
