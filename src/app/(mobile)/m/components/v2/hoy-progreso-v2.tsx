import Link from "next/link";
import type { ReactNode } from "react";

import type { HoyProgresoV2 as HoyProgresoVM } from "../../lib/hoy-progreso-v2";
import { IconoV2, PantallaV2 } from "./pantalla-v2";
import { vistasDe } from "./vistas-v2";
import { puntosDeBarras } from "../../lib/explorar-v2";
import { GraficoExplorableV2 } from "./grafico-explorable-v2";

const CLASE_DE_VEREDICTO = { pos: "mk-pos", aviso: "mk-warn", neutro: "mk-info" } as const;
const CLASE_DE_DATO = { pos: "mk-a mk-tp", neg: "mk-a mk-tn" } as const;

/**
 * Hoy · Progreso de `/m` v2: el mockup `Hoy-Progreso.dc.html`, con su marcado y sus clases. De
 * servidor y sin librería de gráficos: las barras son cajas con el alto que les dio `hoyProgresoV2`.
 */
export function HoyProgresoV2({
  vm,
  inicial,
  cierre,
  capsula,
  ruta,
}: {
  vm: HoyProgresoVM;
  inicial: string;
  /** La fila «Cerrá tu mes», solo en los días de cierre y con su bandera (`ritualCierreEnabled`). */
  cierre?: ReactNode;
  /** El chip «¿Por qué…?» de hoy, si toca (`capsulasEnabled`). */
  capsula?: ReactNode;
  /** La sección «Tu ruta», solo con su bandera (`rutaEnabled`). Va al final. */
  ruta?: ReactNode;
}) {
  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Hoy"
      etiquetaVistas="Vistas de Hoy"
      vistas={vistasDe("hoy", "progreso")}
      derecha={
        <Link className="mk-ib mk-av" href="/m/perfil" aria-label="Cuenta y configuración">
          {inicial}
        </Link>
      }
    >
      <div className="mk-hero" data-hoy-progreso-v2>
        <div className="mk-lb">{vm.etiqueta}</div>
        <div className="mk-big">
          {vm.cifra}
          {vm.conPorcentaje ? (
            <>
              {" "}
              <span className="mk-tm" style={{ fontSize: 26 }}>
                %
              </span>
            </>
          ) : null}
        </div>
        <div className={`mk-vd ${CLASE_DE_VEREDICTO[vm.veredicto.tono]}`}>
          <IconoV2 chico d={vm.veredicto.tono === "pos" ? "M5 12l5 5 9-10" : "M12 8v5M12 16.5v.5"}>
            {vm.veredicto.tono === "pos" ? null : <circle cx="12" cy="12" r="9" />}
          </IconoV2>
          {vm.veredicto.texto}
        </div>
        <p className="mk-sub">{vm.pie}</p>
      </div>

      {cierre}

      <div className="mk-card">
        <div className="mk-r mk-sp">
          <h2 className="mk-h2">Cómo cerró cada mes</h2>
          <span className="mk-note">Libre al cierre</span>
        </div>
        <GraficoExplorableV2
          className="mkv-explorable"
          nombre="progreso"
          puntos={puntosDeBarras(
            vm.barras.map((b) => ({ clave: b.mes, alto: b.alto, texto: b.texto })),
          )}
        >
          <div className="mk-vb" role="img" aria-label={vm.descripcion}>
            {vm.barras.map((b) => (
              <div key={b.mes}>
                <i
                  style={{
                    height: `${b.alto}%`,
                    background: b.enContra ? "var(--c5)" : "var(--accent)",
                    opacity: b.enCurso ? 0.45 : undefined,
                  }}
                />
              </div>
            ))}
          </div>
        </GraficoExplorableV2>
        <div
          className="mk-mono mk-c"
          style={{ display: "grid", gridTemplateColumns: "repeat(6,minmax(0,1fr))", gap: 12 }}
          aria-hidden="true"
        >
          {vm.barras.map((b) => (
            <span key={b.mes} className={b.enContra ? "mk-tn" : undefined}>
              {b.etiqueta}
            </span>
          ))}
        </div>
        <p className="mk-note">{vm.nota}</p>
      </div>

      {capsula}

      {vm.filas.length > 0 ? (
        <div className="mk-card" style={{ padding: "6px 16px" }}>
          <div className="mk-rows">
            {vm.filas.map((f) => (
              <Link className="mk-row" href={f.href} key={f.id} data-fila={f.id}>
                {f.anillo !== undefined ? (
                  <svg
                    className="mk-ring"
                    width="40"
                    height="40"
                    viewBox="0 0 36 36"
                    aria-hidden="true"
                  >
                    <circle className="mk-rg" cx="18" cy="18" r="15.915" />
                    <circle
                      className="mk-rf"
                      cx="18"
                      cy="18"
                      r="15.915"
                      style={{ strokeDasharray: `${f.anillo} 100` }}
                    />
                  </svg>
                ) : (
                  <span className="mk-bub mk-pos">
                    {f.id === "deudas" ? (
                      <IconoV2>
                        <rect x="3" y="5" width="18" height="14" rx="3" />
                        <path d="M3 10h18" />
                      </IconoV2>
                    ) : (
                      <IconoV2 d="M12 2l9 5-9 5-9-5zM3 12l9 5 9-5M3 17l9 5 9-5" />
                    )}
                  </span>
                )}
                <div className="mk-t">
                  <b>{f.titulo}</b>
                  <span>{f.detalle}</span>
                </div>
                <div className={f.tono ? CLASE_DE_DATO[f.tono] : "mk-a"}>{f.dato}</div>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {ruta}
    </PantallaV2>
  );
}
