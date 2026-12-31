"use client";

import { useState } from "react";

import type { GrupoDeIndicadoresV2 } from "../../lib/todos-los-indicadores-v2";

/**
 * Todos los indicadores (ola 1 del doc 24, artboard `C-Indicadores-Todos`): cada grupo en filas,
 * con su mini-gráfica; al tocar una fila, su historia se dibuja arriba. Lo de cliente es elegir.
 */
export function TodosLosIndicadoresV2({ grupos }: { grupos: GrupoDeIndicadoresV2[] }) {
  const todos = grupos.flatMap((g) => g.indicadores);
  const [codigo, setCodigo] = useState(todos.find((i) => i.grande)?.codigo ?? todos[0]?.codigo);
  const elegido = todos.find((i) => i.codigo === codigo);
  if (!elegido) return null;
  return (
    <>
      <div className="mk-card" style={{ gap: 8 }} data-todos-los-indicadores-v2>
        <div className="mk-r mk-sp">
          <b style={{ fontSize: 15 }}>{elegido.etiqueta}</b>
          <span className="mk-num">{elegido.valor}</span>
        </div>
        {elegido.grande ? (
          <>
            <svg
              viewBox="0 0 318 80"
              role="img"
              aria-label={`Historia de ${elegido.etiqueta}`}
              style={{ width: "100%", height: 80 }}
            >
              <path className="mk-gr" d="M0 10H318M0 40H318M0 70H318" />
              <path className="mk-ln" d={elegido.grande} style={{ stroke: "var(--c2)" }} />
            </svg>
            <div className="mk-r mk-sp mk-mono">
              <span>{elegido.desde}</span>
              <span>Hoy</span>
            </div>
          </>
        ) : (
          <span className="mk-note">Todavía no hay historia suficiente para dibujarla.</span>
        )}
      </div>

      {grupos.map((g) => (
        <section key={g.grupo} style={{ display: "contents" }}>
          <h2 className="mk-ey" style={{ margin: "4px 0 0" }}>
            {g.grupo}
          </h2>
          <div className="mk-card" style={{ padding: "0 16px" }}>
            <div className="mk-rows">
              {g.indicadores.map((i, k) => (
                <button
                  key={i.codigo}
                  type="button"
                  className="mk-row"
                  aria-pressed={i.codigo === codigo}
                  onClick={() => setCodigo(i.codigo)}
                  style={{
                    // La elegida se marca de borde a borde de la tarjeta, como en el artboard.
                    ...(i.codigo === codigo
                      ? { margin: "0 -16px", padding: "9px 16px", width: "calc(100% + 32px)" }
                      : { width: "100%" }),
                    textAlign: "left",
                    background: i.codigo === codigo ? "var(--s3)" : "none",
                    border: 0,
                    borderTop: k ? "1px solid var(--line)" : 0,
                    color: "inherit",
                    font: "inherit",
                  }}
                >
                  <div className="mk-t">
                    <b>{i.etiqueta}</b>
                    <span>
                      {i.cambio ? <span className={i.cambio.tono}>{i.cambio.texto} · </span> : null}
                      {i.fuente}
                    </span>
                  </div>
                  {i.mini ? (
                    <svg
                      viewBox="0 0 64 24"
                      aria-hidden="true"
                      style={{ width: 64, height: 24, flex: "none" }}
                    >
                      <path
                        d={i.mini}
                        style={{
                          fill: "none",
                          stroke: "var(--c2)",
                          strokeWidth: 1.8,
                          strokeLinecap: "round",
                          strokeLinejoin: "round",
                        }}
                      />
                    </svg>
                  ) : null}
                  <div className="mk-a">{i.valor}</div>
                </button>
              ))}
            </div>
          </div>
        </section>
      ))}
    </>
  );
}
