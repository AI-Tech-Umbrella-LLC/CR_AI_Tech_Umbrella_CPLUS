"use client";

import "../../sistema-v2.css";
import { useId } from "react";

/**
 * Fecha del sistema 2.0: un `<input type="date">` con la cara del mockup. En el teléfono abre el
 * selector NATIVO de iOS y de Android (el material de Apple que la arquitectura de hoy permite
 * sin tocar el proyecto nativo); en escritorio, el del navegador. El valor viaja como
 * `AAAA-MM-DD`, igual que en la base, sin zona horaria de por medio.
 */
export function FechaV2({
  etiqueta,
  valor,
  minimo,
  maximo,
  ayuda,
  error,
  alCambiar,
}: {
  etiqueta: string;
  valor: string;
  minimo?: string;
  maximo?: string;
  ayuda?: string;
  error?: string;
  alCambiar: (valor: string) => void;
}) {
  const id = useId();
  const describe = [ayuda ? `${id}-ayuda` : "", error ? `${id}-error` : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <label className="mk-fld" htmlFor={id}>
      {etiqueta}
      <input
        id={id}
        type="date"
        value={valor}
        min={minimo}
        max={maximo}
        aria-invalid={error ? true : undefined}
        aria-describedby={describe || undefined}
        onChange={(e) => alCambiar(e.target.value)}
      />
      {ayuda ? (
        <span id={`${id}-ayuda`} className="mks-ayuda">
          {ayuda}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-error`} className="mks-error" role="alert">
          {error}
        </span>
      ) : null}
    </label>
  );
}
