"use client";

import { useState } from "react";

import type { PagoQueFalta } from "../../lib/flujo-recurrentes-v2";
import { HojaV2 } from "./hoja-v2";

/**
 * «Ver los N» de «Lo que falta»: el enlace del mockup, que acá abre una hoja con todos los pagos
 * que faltan, con los mismos renglones de la tarjeta. De cliente solo porque abre la hoja.
 */
export function VerLosPagosV2({ titulo, filas }: { titulo: string; filas: PagoQueFalta[] }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button
        type="button"
        className="mk-lk"
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
      >
        Ver los {filas.length}
      </button>
      <HojaV2 abierta={abierta} titulo={titulo} alCerrar={() => setAbierta(false)}>
        <div className="mk-rows">
          {filas.map((f) => (
            <div className="mk-row" key={f.id}>
              <div className="mk-t">
                <b>{f.nombre}</b>
                <span>{f.cuando}</span>
              </div>
              <div className="mk-a">{f.monto}</div>
            </div>
          ))}
        </div>
      </HojaV2>
    </>
  );
}
