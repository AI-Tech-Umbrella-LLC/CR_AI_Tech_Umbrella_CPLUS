"use client";

import Link from "next/link";
import { useState } from "react";

import type { EscaleraV2 as Datos, EstadoDelHito } from "../../lib/escalera-v2";
import { AyudaV2 } from "./ayuda-v2";

const TONO: Record<EstadoDelHito, string> = {
  alcanzado: "mk-chip mk-pos",
  en_curso: "mk-chip mk-warn",
  pendiente: "mk-chip mk-neu",
};
const ROTULO: Record<EstadoDelHito, string> = {
  alcanzado: "Alcanzado",
  en_curso: "Meta actual",
  pendiente: "Pendiente",
};

/**
 * La escalera de Libertad (ola 1 del doc 24, artboard `C-Libertad-Escalera`): los tres hitos, de
 * dónde sale el número de seguridad y el retorno 4/6/8/10 %. Lo de cliente es elegir el retorno.
 */
export function EscaleraV2({ datos }: { datos: Datos }) {
  const actual = Math.max(
    0,
    datos.tasas.findIndex((t) => t.actual),
  );
  const [i, setI] = useState(actual);
  const tasa = datos.tasas[i];
  return (
    <>
      <div className="mk-card" data-escalera-v2>
        <div className="mk-r mk-sp">
          <h2 className="mk-h2">Tus tres hitos</h2>
          <AyudaV2 titulo="Qué es cada hito">
            Cada hito es el capital que, rindiendo, paga una parte de tu vida sin trabajar: lo
            esencial, tu vida de hoy y la vida que querés.
          </AyudaV2>
        </div>
        <div className="mk-rows">
          {datos.hitos.map((h) => (
            <div className="mk-row" key={h.clave} style={{ alignItems: "flex-start" }}>
              <div className="mk-t" style={{ gap: 6 }}>
                <span className="mk-r mk-sp">
                  <b>{h.titulo}</b>
                  <span className={TONO[h.estado]}>{ROTULO[h.estado]}</span>
                </span>
                <span>{h.nota}</span>
                {h.falta === "esenciales" ? (
                  <Link className="mk-lk" href="/m/gastos">
                    Marcar esenciales en Gastos
                  </Link>
                ) : h.falta === "estilo" ? (
                  <span className="mk-note">Definí tu estilo de vida para calcularlo.</span>
                ) : (
                  <>
                    {h.estado === "alcanzado" ? null : (
                      <div className="mk-bar" aria-hidden="true">
                        <i style={{ width: `${h.avance}%` }} />
                      </div>
                    )}
                    <span className="mk-r mk-sp">
                      <span className="mk-num">{h.monto}</span>
                      <span className="mk-mono">{h.avance} %</span>
                    </span>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {datos.seguridad ? (
        <div className="mk-card" style={{ gap: 10 }}>
          <h2 className="mk-h2">De dónde sale tu número de seguridad</h2>
          <div className="mk-r mk-sp">
            <span>Gasto esencial mensual</span>
            <span className="mk-num">{datos.seguridad.total}</span>
          </div>
          {datos.seguridad.aviso ? <span className="mk-note">{datos.seguridad.aviso}</span> : null}
          {datos.seguridad.partes.map((p) => (
            <div className="mk-r mk-sp mk-note" key={p.etiqueta}>
              <span>{p.etiqueta}</span>
              <span className="mk-num">{p.monto}</span>
            </div>
          ))}
          {datos.seguridad.excluidas.map((p) => (
            <div className="mk-r mk-sp mk-note" key={p.nombre}>
              <span>
                {p.nombre}. {p.via}
              </span>
              <span className="mk-num">{p.monto}</span>
            </div>
          ))}
          <Link className="mk-lk" href="/m/gastos">
            Ajustar qué es esencial
          </Link>
        </div>
      ) : null}

      <div className="mk-card" style={{ gap: 10 }}>
        <div className="mk-r mk-sp">
          <h2 className="mk-h2">¿Y si el retorno no fuera 8 %?</h2>
          <AyudaV2 titulo="Por qué cambia">
            El capital para sostener tu vida actual cambia con el retorno que asumas. El cálculo usa
            8 % anual.
          </AyudaV2>
        </div>
        <div className="mk-r" role="group" aria-label="Retorno anual" style={{ gap: 6 }}>
          {datos.tasas.map((t, k) => (
            <button
              key={t.etiqueta}
              type="button"
              className={k === i ? "mk-pl mk-on" : "mk-pl"}
              aria-pressed={k === i}
              onClick={() => setI(k)}
            >
              {t.actual ? `${t.etiqueta} · actual` : t.etiqueta}
            </button>
          ))}
        </div>
        {tasa ? (
          <div className="mk-r mk-sp">
            <span>Independencia con {tasa.etiqueta}</span>
            <span className="mk-num">{tasa.monto}</span>
          </div>
        ) : null}
      </div>
    </>
  );
}
