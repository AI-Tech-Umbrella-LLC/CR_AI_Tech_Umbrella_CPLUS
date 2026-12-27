"use client";

import { HelpTip } from "@/components/shared/help-tip";

/** El «?» de «Precio del 26 dic, 14:05» (`HoldingPerformance.precioConHora`). */
export function AyudaDePrecio({ label = "Por qué el precio tiene hora" }: { label?: string }) {
  return (
    <HelpTip
      text="No pudimos actualizar este precio. Te mostramos el último que tenemos."
      label={label}
    />
  );
}

/** La hora de un precio que no es reciente, con su «?». */
export function NotaDePrecio({ texto }: { texto: string }) {
  return (
    <>
      <span style={{ fontStyle: "italic" }}>{texto}</span> <AyudaDePrecio />
    </>
  );
}

/** La misma nota, en la celda de rendimiento de la tabla de la web. */
export default function NotaDePrecioEnCelda({ texto }: { texto: string }) {
  return (
    <div className="cell-sub muted" style={{ lineHeight: 1.3 }}>
      <NotaDePrecio texto={texto} />
    </div>
  );
}
