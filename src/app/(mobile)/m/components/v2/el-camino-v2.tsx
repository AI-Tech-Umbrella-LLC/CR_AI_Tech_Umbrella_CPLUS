"use client";

import { useState } from "react";

import type { PatrimonioLibertadV2 } from "../../lib/patrimonio-libertad-v2";
import { AyudaV2 } from "./ayuda-v2";
import { GraficoExplorableV2 } from "./grafico-explorable-v2";

const CLASE_DE_LLEGADA = { info: "mk-vd mk-info", pos: "mk-vd mk-pos", warn: "mk-vd mk-warn" };
const CLASE_DE_CHIP = { neu: "mk-chip mk-neu", pos: "mk-chip mk-pos" };

/**
 * El titular, «El camino» y «Con qué se calcula» de Patrimonio · Libertad: las tres piezas del
 * mockup que cambian juntas al elegir un aporte. De cliente solo por eso; los tres caminos ya
 * vienen armados del servidor.
 */
export function ElCaminoV2({ vm }: { vm: PatrimonioLibertadV2 }) {
  const [elegido, setElegido] = useState(0);
  const e = vm.escenarios[elegido] ?? vm.escenarios[0];
  const c = vm.camino;
  const s = vm.supuestos;

  return (
    <>
      <div className="mk-hero" data-patrimonio-libertad-v2>
        <div className="mk-lb">
          Avance hacia tu libertad financiera{" "}
          <AyudaV2 titulo="Qué significa">{vm.queSignifica}</AyudaV2>
        </div>
        <div className="mk-big">
          {vm.avance ?? "—"}{" "}
          <span className="mk-tm" style={{ fontSize: 26 }}>
            %
          </span>
        </div>
        {e ? (
          <div className="mk-r" aria-live="polite" data-llegada>
            <span className={CLASE_DE_LLEGADA[e.llegas.tono]}>{e.llegas.texto}</span>
            <span className={CLASE_DE_CHIP[e.chip.tono]}>{e.chip.texto}</span>
          </div>
        ) : null}
      </div>

      {c ? (
        <div className="mk-card" data-el-camino>
          <div className="mk-r mk-sp">
            <h2 className="mk-h2">El camino</h2>
            <div className="mk-r">
              <span className="mk-tag mk-pos">Dato real</span>
              <span className="mk-tag mk-info">Proyección</span>
            </div>
          </div>
          <GraficoExplorableV2
            className="mk-ch"
            nombre="libertad"
            puntos={e?.explorar ?? []}
            key={elegido}
          >
            <svg viewBox="0 0 318 120" role="img" aria-label={c.descripcion}>
              <path className="mk-gr" d="M0 110H318" />
              <path
                className="mk-gr"
                d="M0 24H318"
                style={{ stroke: "var(--dim)", strokeDasharray: "6 5" }}
              />
              {e?.proyeccion ? (
                <path
                  className="mk-lp"
                  d={e.proyeccion}
                  style={{
                    stroke: "var(--c2)",
                    opacity: 1,
                    strokeWidth: 2.4,
                    strokeDasharray: "1 6",
                  }}
                />
              ) : null}
              {c.real ? <path className="mk-ln" d={c.real} data-dato-real /> : null}
              <circle className="mk-dot" cx={c.hoy.x} cy={c.hoy.y} r="4" />
              {e && e.llegada !== null ? (
                <circle
                  className="mk-dot"
                  cx={e.llegada}
                  cy="24"
                  r="5"
                  style={{ stroke: "var(--c2)" }}
                />
              ) : null}
            </svg>
            <span className="mk-mono" style={{ position: "absolute", left: 0, top: 4 }}>
              {c.objetivo}
            </span>
          </GraficoExplorableV2>
          <div className="mk-r mk-sp mk-mono">
            {c.eje.map((anio) => (
              <span key={anio}>{anio}</span>
            ))}
          </div>
        </div>
      ) : null}

      {s ? (
        <div className="mk-card" style={{ gap: 10 }} data-con-que-se-calcula>
          <div className="mk-r mk-sp">
            <h2 className="mk-h2">Con qué se calcula</h2>
            <span className="mk-tag mk-warn">Supuesto</span>
          </div>
          <div className="mk-col">
            <span className="mk-note">Aporte mensual a ahorro e inversión</span>
            <div className="mk-r">
              {vm.escenarios.map((opcion, i) => (
                <button
                  type="button"
                  key={opcion.pildora}
                  className={i === elegido ? "mk-pl mk-on" : "mk-pl"}
                  aria-pressed={i === elegido}
                  onClick={() => setElegido(i)}
                >
                  {opcion.pildora}
                </button>
              ))}
            </div>
          </div>
          <div className="mk-r mk-sp">
            <span>Rendimiento real</span>
            <span className="mk-num">{s.rendimiento}</span>
          </div>
          <div className="mk-r mk-sp">
            <span>Gasto mensual al retirarte</span>
            <span className="mk-num">{s.gasto}</span>
          </div>
          <p className="mk-note">{s.nota}</p>
        </div>
      ) : null}
    </>
  );
}
