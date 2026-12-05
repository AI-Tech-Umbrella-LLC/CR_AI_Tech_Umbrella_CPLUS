"use client";

import { useState } from "react";

import type { RangoDePatrimonio } from "../../lib/patrimonio-resumen-v2";
import { GraficoExplorableV2 } from "./grafico-explorable-v2";

/**
 * «Cómo ha crecido»: la tarjeta del mockup con sus tres rangos (6 M · 1 A · Todo). De cliente solo
 * porque las píldoras cambian de rango; los tres trazos ya vienen armados del servidor.
 */
export function ComoHaCrecidoV2({
  rangos,
  inicial,
}: {
  rangos: RangoDePatrimonio[];
  inicial: RangoDePatrimonio["id"];
}) {
  const [elegido, setElegido] = useState(inicial);
  const hayTrazo = rangos.some((r) => r.grafico);
  const g = rangos.find((r) => r.id === elegido)?.grafico ?? null;

  return (
    <div className="mk-card" data-como-ha-crecido>
      <div className="mk-r mk-sp">
        <h2 className="mk-h2">Cómo ha crecido</h2>
        {hayTrazo ? (
          <div className="mk-r" style={{ gap: 4 }}>
            {rangos.map((r) => (
              <button
                type="button"
                key={r.id}
                className={r.id === elegido ? "mk-pl mk-on" : "mk-pl"}
                style={{ height: 36, padding: "0 12px" }}
                aria-pressed={r.id === elegido}
                onClick={() => setElegido(r.id)}
              >
                {r.etiqueta}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {g ? (
        <>
          <GraficoExplorableV2
            className="mk-ch"
            nombre="patrimonio"
            puntos={g.explorar}
            key={elegido}
          >
            <svg viewBox="0 0 318 120" role="img" aria-label={g.descripcion}>
              <path className="mk-gr" d="M0 20H318M0 65H318M0 110H318" />
            </svg>
            {/* `key`: al cambiar de rango el trazo se vuelve a revelar, como al entrar. */}
            <div className="mk-rv" key={elegido}>
              <svg viewBox="0 0 318 120" aria-hidden="true">
                <path className="mk-ar" d={g.area} />
                <path className="mk-ln" d={g.linea} />
                <circle className="mk-dot" cx={g.punto.x} cy={g.punto.y} r="5" />
              </svg>
            </div>
          </GraficoExplorableV2>
          <div className="mk-r mk-sp mk-mono">
            {g.eje.map((d) => (
              <span key={d.texto} className={d.ultimo ? "mk-tp" : undefined}>
                {d.texto}
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="mk-note">
          Todavía no hay historia para dibujar: el trazo aparece con el segundo cierre de mes.
        </p>
      )}
    </div>
  );
}
