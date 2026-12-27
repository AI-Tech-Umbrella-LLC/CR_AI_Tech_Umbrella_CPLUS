"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

import { IconoV2 } from "./pantalla-v2";

/** La hoja va en su propio trozo de JS: se trae al tocar la fila, igual que sus datos. */
const Hoja = dynamic(() => import("./tu-semana-hoja-v2").then((m) => m.TuSemanaHojaV2), {
  ssr: false,
});

/**
 * La fila «Tu semana» de Flujo · Resumen: abre la hoja con el resumen de la semana. La monta la
 * página solo con `NEXT_PUBLIC_TU_SEMANA` encendida.
 */
export function TuSemanaV2({ rango }: { rango: string }) {
  const [vez, setVez] = useState(0);
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button
        type="button"
        className="mk-card"
        // En escritorio la pantalla es una grilla de dos columnas: la fila va de lado a lado.
        style={{
          flexDirection: "row",
          alignItems: "center",
          padding: "12px 16px",
          gridColumn: "1 / -1",
        }}
        aria-haspopup="dialog"
        data-tu-semana
        onClick={() => {
          setVez((v) => v + 1);
          setAbierta(true);
        }}
      >
        <span className="mk-bub">
          <IconoV2>
            <rect x="3" y="5" width="18" height="16" rx="3" />
            <path d="M3 10h18M8 3v4M16 3v4M8 15h8" />
          </IconoV2>
        </span>
        <span className="mk-col mk-gr1" style={{ gap: 2, textAlign: "left" }}>
          <b>Tu semana</b>
          <span className="mk-sub">Cómo te fue del {rango}</span>
        </span>
        <IconoV2 className="mk-tm" d="M9 6l6 6-6 6" />
      </button>
      {vez > 0 ? <Hoja abierta={abierta} vez={vez} alCerrar={() => setAbierta(false)} /> : null}
    </>
  );
}
