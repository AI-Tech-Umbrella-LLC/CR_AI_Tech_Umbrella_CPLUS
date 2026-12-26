"use client";

import "../../sistema-v2.css";
import { useId, useState } from "react";

import { formatMoney } from "@/lib/format";
import { leerMontoTecleado, type ReglasDeMonto } from "@/lib/monto-tecleado";

/**
 * Campo de moneda del sistema 2.0. La cara es la del mockup (`.mk-fld`); la lectura, la de
 * `leerMontoTecleado` (F-2: «2 mil» es 2.000, y una palabra que no entiende es un error con
 * nombre, nunca otro número).
 *
 * Debajo del campo dice cómo lo entendió («Se guarda como ₡2.000»): quien escribe ve el número
 * que se va a guardar antes de guardarlo. Abre el teclado numérico del teléfono (`inputmode`).
 * Solo muestra: el valor se entrega a quien lo usa, que decide qué hacer con él.
 */
export function MontoV2({
  etiqueta,
  moneda = "CRC",
  valorInicial = "",
  ayuda,
  reglas,
  alCambiar,
}: {
  etiqueta: string;
  moneda?: string;
  valorInicial?: string;
  ayuda?: string;
  reglas?: ReglasDeMonto;
  alCambiar?: (valor: number | undefined) => void;
}) {
  const id = useId();
  const [texto, setTexto] = useState(valorInicial);
  const [tocado, setTocado] = useState(valorInicial !== "");
  const decimales = reglas?.decimales ?? (moneda === "CRC" ? 0 : 2);
  const lectura = leerMontoTecleado(texto, { ...reglas, decimales });
  const error = tocado ? lectura.error : undefined;
  const describe = [ayuda ? `${id}-ayuda` : "", error ? `${id}-error` : `${id}-lectura`]
    .filter(Boolean)
    .join(" ");
  return (
    <label className="mk-fld" htmlFor={id}>
      {etiqueta}
      <span className="mks-monto">
        <span aria-hidden="true">{moneda === "CRC" ? "₡" : "$"}</span>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          value={texto}
          aria-invalid={error ? true : undefined}
          aria-describedby={describe}
          onChange={(e) => {
            setTexto(e.target.value);
            alCambiar?.(leerMontoTecleado(e.target.value, { ...reglas, decimales }).valor);
          }}
          onBlur={() => setTocado(true)}
        />
      </span>
      {ayuda ? (
        <span id={`${id}-ayuda`} className="mks-ayuda">
          {ayuda}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-error`} className="mks-error" role="alert">
          {error}
        </span>
      ) : (
        <span id={`${id}-lectura`} className="mks-lectura" aria-live="polite">
          {lectura.valor !== undefined
            ? `Se guarda como ${formatMoney(lectura.valor, moneda, decimales)}`
            : ""}
        </span>
      )}
    </label>
  );
}
