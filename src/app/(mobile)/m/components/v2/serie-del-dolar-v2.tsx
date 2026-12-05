"use client";

import { useState } from "react";

import type { RangoDelDolar } from "../../lib/patrimonio-indicadores-v2";
import { GraficoExplorableV2 } from "./grafico-explorable-v2";

/**
 * La serie del dólar de venta: la tarjeta del mockup con sus tres rangos (30 D · 1 A · 5 A). De
 * cliente solo porque las píldoras cambian de rango; los tres trazos ya vienen armados del
 * servidor.
 */
export function SerieDelDolarV2({ rangos }: { rangos: RangoDelDolar[] }) {
  const [elegido, setElegido] = useState<RangoDelDolar["id"]>("30d");
  const r = rangos.find((x) => x.id === elegido) ?? rangos[0];
  if (!r) return null;
  const t = r.trazo;

  return (
    <div className="mk-card" data-serie-del-dolar>
      <div className="mk-r mk-sp">
        <h2 className="mk-h2">{r.titulo}</h2>
        <div className="mk-r" style={{ gap: 4 }}>
          {rangos.map((x) => (
            <button
              type="button"
              key={x.id}
              className={x.id === elegido ? "mk-pl mk-on" : "mk-pl"}
              style={{ height: 36, padding: "0 12px" }}
              aria-pressed={x.id === elegido}
              onClick={() => setElegido(x.id)}
            >
              {x.etiqueta}
            </button>
          ))}
        </div>
      </div>
      {t ? (
        <GraficoExplorableV2 className="mk-ch" nombre="dolar" puntos={t.explorar} key={elegido}>
          <svg viewBox="0 0 318 90" role="img" aria-label={t.descripcion}>
            <path className="mk-gr" d="M0 10H318M0 45H318M0 80H318" />
          </svg>
          {/* `key`: al cambiar de rango el trazo se vuelve a revelar, como al entrar. */}
          <div className="mk-rv" key={elegido}>
            <svg viewBox="0 0 318 90" aria-hidden="true">
              <path className="mk-ln" d={t.linea} style={{ stroke: "var(--c2)" }} />
              <circle
                className="mk-dot"
                cx={t.punto.x}
                cy={t.punto.y}
                r="5"
                style={{ stroke: "var(--c2)" }}
              />
            </svg>
          </div>
        </GraficoExplorableV2>
      ) : (
        <p className="mk-note">Todavía no hay datos suficientes para dibujar este período.</p>
      )}
    </div>
  );
}
