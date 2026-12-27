"use client";

import { useState } from "react";

import { HelpTip } from "@/components/shared/help-tip";
import { AYUDA_PRECIO_CON_HORA } from "@/modules/wealth/constants";

import type { PosicionV2 } from "../../lib/patrimonio-inversiones-v2";
import { HojaV2 } from "./hoja-v2";
import { PosicionRenglonV2 } from "./posicion-v2";

/**
 * «Ver las N» de «En qué está»: el enlace del mockup, que acá abre una hoja con todas las
 * posiciones, con los mismos renglones de la tarjeta. De cliente solo porque abre la hoja.
 */
export function VerLasPosicionesV2({
  rotulo,
  posiciones,
}: {
  rotulo: string;
  posiciones: PosicionV2[];
}) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button
        type="button"
        className="mk-lk"
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
      >
        {rotulo}
      </button>
      <HojaV2 abierta={abierta} titulo="En qué está" alCerrar={() => setAbierta(false)}>
        {posiciones.some((p) => p.precioConHora) ? (
          <div className="mk-r mk-note" style={{ gap: 6 }}>
            Precios con hora
            <HelpTip text={AYUDA_PRECIO_CON_HORA} label="Por qué hay precios con hora" />
          </div>
        ) : null}
        <div className="mk-rows">
          {posiciones.map((p) => (
            <PosicionRenglonV2 posicion={p} key={p.id} />
          ))}
        </div>
      </HojaV2>
    </>
  );
}
