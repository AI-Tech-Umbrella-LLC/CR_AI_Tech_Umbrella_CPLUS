"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

import { AyudaV2 } from "./ayuda-v2";
import { useAvisoV2 } from "./hoja-v2";
import { IconoV2 } from "./pantalla-v2";

/** La hoja va en su propio trozo de JS: la fila está a la vista ocho días y casi nadie la abre dos veces. */
const CierreDelMesHojaV2 = dynamic(
  () => import("./cierre-del-mes-hoja-v2").then((m) => m.CierreDelMesHojaV2),
  { ssr: false },
);

/** Igual que el «+» de registrar: se trae con la pantalla ya a la vista, para que el toque no espere. */
const ESPERA_PARA_TRAER_MS = 1200;

/**
 * La fila «Cerrá tu mes» de Hoy · Progreso, del día 28 al 5. No sabe nada del mes salvo su nombre:
 * el ritual se lee recién al abrir la hoja.
 */
export function CierreDelMesV2({ mes }: { mes: string }) {
  const [abierta, setAbierta] = useState(false);
  const [traida, setTraida] = useState(false);
  const [repasado, setRepasado] = useState(false);
  const [aviso, avisar] = useAvisoV2();

  useEffect(() => {
    const id = window.setTimeout(() => setTraida(true), ESPERA_PARA_TRAER_MS);
    return () => window.clearTimeout(id);
  }, []);

  return (
    // En el escritorio la pantalla es una cuadrícula de dos columnas: la fila va a todo el ancho,
    // para no dejar un hueco al lado del gráfico. En el teléfono `gridColumn` no hace nada.
    <div
      className="mk-card"
      style={{ padding: "6px 16px", gridColumn: "1 / -1" }}
      data-cierre-del-mes
    >
      <div className="mk-r" style={{ gap: 16 }}>
        <button
          type="button"
          className="mk-row mkv-renglon-tocable"
          style={{ minWidth: 0 }}
          aria-haspopup="dialog"
          onClick={() => {
            setTraida(true);
            setAbierta(true);
          }}
        >
          <span className="mk-bub">
            <IconoV2>
              <rect x="3" y="5" width="18" height="16" rx="3" />
              <path d="M3 10h18M8 3v4M16 3v4M9 15.5l2 2 4-4" />
            </IconoV2>
          </span>
          <span className="mk-t">
            <b style={{ whiteSpace: "normal" }}>Cerrá tu mes</b>
            <span>{repasado ? `Ya repasaste ${mes}` : `Un repaso corto de ${mes}`}</span>
          </span>
          <IconoV2 className="mk-tm" d="M9 6l6 6-6 6" />
        </button>
        <AyudaV2 titulo="Qué es el cierre del mes">
          Son cuatro pasos: cómo te fue en {mes}, lo que lograste, un aprendizaje y lo que sigue. No
          cambia tus datos y podés repetirlo hasta el día 5. Si sumamos monedas distintas, usamos el
          tipo de cambio de hoy.
        </AyudaV2>
      </div>
      {traida ? (
        <CierreDelMesHojaV2
          abierta={abierta}
          mes={mes}
          alCerrar={() => setAbierta(false)}
          alTerminar={() => {
            setAbierta(false);
            setRepasado(true);
            avisar(`Terminaste el repaso de ${mes}`);
          }}
        />
      ) : null}
      {aviso}
    </div>
  );
}
