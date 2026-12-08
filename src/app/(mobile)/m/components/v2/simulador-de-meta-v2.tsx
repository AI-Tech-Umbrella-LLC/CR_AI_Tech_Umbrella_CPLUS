"use client";

import { useState } from "react";

import { formatMoney } from "@/lib/format";

import { simularAporte, type SimuladorDeMeta } from "../../lib/planes-metas-v2";

/**
 * «¿Y si le sumás?»: el simulador del mockup. De cliente porque el deslizador responde al dedo; la
 * cuenta es `simularAporte`, la misma del servidor. No guarda nada: es para probar.
 */
export function SimuladorDeMetaV2({
  simulador,
  moneda,
  hoyISO,
}: {
  simulador: SimuladorDeMeta;
  moneda: string;
  hoyISO: string;
}) {
  const [extra, setExtra] = useState(simulador.inicial);
  const resultado = simularAporte(simulador, extra, hoyISO);
  const mas = `+${formatMoney(extra, moneda, 0)}`;

  return (
    <div className="mk-card" style={{ gap: 6 }} data-simulador>
      <div className="mk-r mk-sp">
        <label className="mk-h2" htmlFor="simulador-de-meta">
          {simulador.pregunta}
        </label>
        <span className="mk-num">{mas}</span>
      </div>
      <input
        id="simulador-de-meta"
        type="range"
        min={0}
        max={simulador.maximo}
        step={simulador.paso}
        value={extra}
        aria-valuetext={`${mas} al mes`}
        onChange={(e) => setExtra(Number(e.target.value))}
        style={{
          width: "100%",
          height: 44,
          margin: 0,
          accentColor: simulador.color ?? "var(--accent)",
        }}
      />
      <div className="mk-r mk-sp" aria-live="polite">
        <span className="mk-sub">
          {resultado.llega ? (
            <>
              {simulador.nombre} llega en <b style={{ color: "var(--text)" }}>{resultado.llega}</b>
            </>
          ) : (
            <>{simulador.nombre} todavía no tiene fecha</>
          )}
        </span>
        <span className={resultado.mejora ? "mk-chip mk-pos" : "mk-chip mk-neu"}>
          {resultado.antes}
        </span>
      </div>
    </div>
  );
}
