"use client";

import Link from "next/link";
import { useState } from "react";

import type { EstadoDeEtapa, RutaV2 as RutaVM } from "../../lib/ruta-v2";
import { HojaV2 } from "./hoja-v2";
import { IconoV2 } from "./pantalla-v2";

/** El tramo de cada etapa: lleno, atenuado como el mes en curso del gráfico de arriba, o vacío. */
const TRAMO: Record<EstadoDeEtapa, number | null> = { hecha: 1, actual: 0.45, futura: null };

/**
 * «Tu ruta»: la etapa actual, qué falta y una acción. Las cinco etapas, con lo que pide cada
 * una, van en la hoja.
 */
export function RutaV2({ vm }: { vm: RutaVM }) {
  const [abierta, setAbierta] = useState(false);
  return (
    // En el escritorio la pantalla es una cuadrícula de dos columnas: la sección va a todo el ancho.
    <section
      className="mk-card"
      style={{ gridColumn: "1 / -1" }}
      aria-labelledby="tu-ruta"
      data-ruta-v2
    >
      <div className="mk-r mk-sp">
        <h2 className="mk-h2" id="tu-ruta">
          Tu ruta
        </h2>
        <span className="mk-note">{vm.avance}</span>
      </div>
      <div
        style={{ display: "grid", gridTemplateColumns: "repeat(5,minmax(0,1fr))", gap: 6 }}
        aria-hidden="true"
      >
        {vm.etapas.map((e) => {
          const opacidad = TRAMO[e.estado];
          return (
            <div className="mk-bar" key={e.nivel}>
              {opacidad === null ? null : <i style={{ width: "100%", opacity: opacidad }} />}
            </div>
          );
        })}
      </div>
      <div className="mk-col" style={{ gap: 3 }}>
        <b>{vm.etapa}</b>
        <span className="mk-sub">{vm.falta}</span>
      </div>
      <div className="mk-r" style={{ flexWrap: "wrap", columnGap: 16 }}>
        <Link className="mk-pl mk-go" href={vm.accion.href}>
          {vm.accion.texto}
        </Link>
        <button
          type="button"
          className="mk-lk mkv-enlace"
          aria-haspopup="dialog"
          onClick={() => setAbierta(true)}
        >
          Ver las etapas
        </button>
      </div>

      <HojaV2 abierta={abierta} titulo="Las cinco etapas" alCerrar={() => setAbierta(false)}>
        {vm.etapas.some((e) => e.estado === "actual") ? (
          <p className="mk-note">Van en orden: tu etapa es la primera que falta.</p>
        ) : null}
        <ol className="mk-rows" role="list">
          {vm.etapas.map((e) => (
            <li
              className="mk-row"
              key={e.nivel}
              aria-current={e.estado === "actual" ? "step" : undefined}
              data-etapa={e.estado}
            >
              <span className="mk-bub">
                {e.estado === "hecha" ? (
                  <IconoV2 d="M5 12l5 5 9-10" />
                ) : (
                  <span className="mk-num">{e.nivel}</span>
                )}
              </span>
              <div className="mk-t">
                <b style={{ whiteSpace: "normal" }}>{e.nombre}</b>
                <span>{e.condicion}</span>
              </div>
              <div className="mk-a">
                <span style={e.estado === "actual" ? { color: "var(--text)" } : undefined}>
                  {e.dice}
                </span>
              </div>
            </li>
          ))}
        </ol>
      </HojaV2>
    </section>
  );
}
