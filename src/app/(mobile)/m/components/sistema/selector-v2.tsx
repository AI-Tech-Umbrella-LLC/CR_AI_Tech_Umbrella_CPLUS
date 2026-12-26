"use client";

import "../../sistema-v2.css";
import { useId } from "react";

import { vibrar } from "@/lib/capacitor/haptica";

export type OpcionV2 = { valor: string; texto: string };

/**
 * Selector del sistema 2.0 para listas LARGAS (moneda, sobre, categoría). Es un `<select>` de
 * verdad con la cara del mockup: en el teléfono abre la rueda nativa, con teclado se recorre con
 * las flechas y un lector de pantalla lo anuncia como lo que es. Para dos a cinco opciones
 * visibles se usan los chips del mockup (`.mk-pl`), no este selector.
 */
export function SelectorV2({
  etiqueta,
  opciones,
  valor,
  ayuda,
  alCambiar,
}: {
  etiqueta: string;
  opciones: OpcionV2[];
  valor: string;
  ayuda?: string;
  alCambiar: (valor: string) => void;
}) {
  const id = useId();
  return (
    <label className="mk-fld" htmlFor={id}>
      {etiqueta}
      <span className="mks-select">
        <select
          id={id}
          value={valor}
          aria-describedby={ayuda ? `${id}-ayuda` : undefined}
          onChange={(e) => {
            vibrar("seleccion");
            alCambiar(e.target.value);
          }}
        >
          {opciones.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.texto}
            </option>
          ))}
        </select>
        <svg className="mk-ic mk-s" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 9l6 6 6-6"></path>
        </svg>
      </span>
      {ayuda ? (
        <span id={`${id}-ayuda`} className="mks-ayuda">
          {ayuda}
        </span>
      ) : null}
    </label>
  );
}
