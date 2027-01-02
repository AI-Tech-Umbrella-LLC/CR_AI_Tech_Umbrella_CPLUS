import Link from "next/link";
import type { ReactNode } from "react";

import type { PlanesDeudasDatos } from "../../lib/planes-deudas-datos";
import { AgregarDeudaV2 } from "./agregar-deuda-v2";
import { DeudaV2 } from "./deuda-v2";
import { AyudaV2 } from "./ayuda-v2";
import { IconoV2, PantallaV2 } from "./pantalla-v2";
import { vistasDe } from "./vistas-v2";
import { GraficoExplorableV2 } from "./grafico-explorable-v2";

const CLASE_DE_VEREDICTO = { pos: "mk-pos", info: "mk-info", aviso: "mk-warn" } as const;

/**
 * Planes · Deudas de `/m` v2: el mockup `Planes-Deudas.dc.html`, con su marcado y sus clases. De
 * servidor y sin librería de gráficos: los trazos se los dio `planesDeudasV2`.
 */
export function PlanesDeudasV2({
  datos,
  inicial,
  hrefAdministrar,
  capsula,
}: {
  datos: PlanesDeudasDatos;
  /** La inicial de la persona, para el botón de cuenta. */
  inicial: string;
  /** La pantalla de siempre: los pagos anteriores de cada deuda y la calculadora. */
  hrefAdministrar: string;
  /** El chip «¿Por qué…?» de hoy, si toca (`capsulasEnabled`). */
  capsula?: ReactNode;
}) {
  const { vm, pagables, editables, hoyISO } = datos;
  const tono = vm.veredicto.tono;
  const g = vm.grafico;
  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Planes"
      etiquetaVistas="Vistas de Planes"
      vistas={vistasDe("planes", "deudas")}
      derecha={
        <Link className="mk-ib mk-av" href="/m/perfil" aria-label="Cuenta y configuración">
          {inicial}
        </Link>
      }
    >
      <div className="mk-hero" data-planes-deudas-v2>
        <div className="mk-lb">
          Libre de deudas en <AyudaV2 titulo="Cómo se calcula">{vm.comoSeCalcula}</AyudaV2>
        </div>
        <div className="mk-big">{vm.libreEn ?? "Sin fecha"}</div>
        <div className={`mk-vd ${CLASE_DE_VEREDICTO[tono]}`}>
          <IconoV2 chico d={tono === "pos" ? "M5 12l5 5 9-10" : "M12 8v5M12 16.5v.5"}>
            {tono === "pos" ? null : <circle cx="12" cy="12" r="9" />}
          </IconoV2>
          {vm.veredicto.texto}
        </div>
      </div>

      {g ? (
        <div className="mk-card" data-como-baja>
          <div className="mk-r mk-sp">
            <h2 className="mk-h2">Cómo baja lo que debés</h2>
            <div className="mk-r" style={{ gap: 12 }}>
              <span className="mk-r mk-note" style={{ gap: 5 }}>
                <i className="mk-dt" style={{ background: "var(--accent)" }} />
                Tu plan
              </span>
              {g.minimos ? (
                <span className="mk-r mk-note" style={{ gap: 5 }}>
                  <i className="mk-dt" style={{ background: "var(--dim)" }} />
                  Mínimos
                </span>
              ) : null}
            </div>
          </div>
          <GraficoExplorableV2 className="mk-ch" nombre="deudas" puntos={g.explorar}>
            <svg viewBox="0 0 318 120" role="img" aria-label={g.descripcion}>
              <path className="mk-gr" d="M0 14H318M0 62H318M0 110H318" />
              {g.minimos ? <path className="mk-ld" d={g.minimos} /> : null}
            </svg>
            <div className="mk-rv">
              <svg viewBox="0 0 318 120" aria-hidden="true">
                <path className="mk-ar" d={g.area} />
                <path className="mk-ln" d={g.linea} />
                {g.puntos.map((p) => (
                  <circle className="mk-dot" key={`${p.x}-${p.y}`} cx={p.x} cy={p.y} r={p.r} />
                ))}
              </svg>
            </div>
          </GraficoExplorableV2>
          <div className="mk-r mk-sp mk-mono">
            {g.eje.map((d) => (
              <span key={d.texto} className={d.fin ? "mk-tp" : undefined}>
                {d.texto}
              </span>
            ))}
          </div>
          {g.nota ? <p className="mk-note">{g.nota}</p> : null}
        </div>
      ) : null}

      {vm.deudas.length > 0 ? (
        <div className="mk-card" style={{ gap: 14 }} data-deudas>
          {vm.deudas.map((d) =>
            pagables?.[d.id] && hoyISO ? (
              // Con la deuda guardada a mano, el renglón se toca y abre su hoja de pago.
              <DeudaV2
                key={d.id}
                fila={d}
                deuda={pagables[d.id]!}
                hoyISO={hoyISO}
                editable={editables?.[d.id]}
              />
            ) : (
              <div className="mk-col" style={{ gap: 8 }} key={d.id} data-deuda={d.id}>
                <div className="mk-r mk-sp">
                  <b>{d.nombre}</b>
                  <span className="mk-num">{d.saldo}</span>
                </div>
                {d.pagado !== null ? (
                  <div
                    className="mk-bar"
                    role="img"
                    aria-label={`${d.pagado} % pagado de ${d.nombre}`}
                  >
                    <i style={{ width: `${d.pagado}%`, background: d.color }} />
                  </div>
                ) : null}
                <div className="mk-r mk-sp mk-note">
                  <span className={d.primera ? "mk-chip mk-neg" : "mk-chip mk-neu"}>{d.orden}</span>
                  <span>{d.detalle}</span>
                </div>
              </div>
            ),
          )}
        </div>
      ) : null}

      {vm.vacio ? (
        <div className="mk-card" data-sin-deudas>
          <b>{vm.vacio.titulo}</b>
          <span className="mk-note">{vm.vacio.nota}</span>
        </div>
      ) : null}

      {capsula}

      {/* Agregar una deuda, en su hoja (ola 2 del doc 24); editarla, borrarla o anotarle un pago,
          en la hoja de cada una. Los pagos anteriores y la calculadora siguen en la pantalla de
          siempre, a un toque. */}
      <div className="mk-r" style={{ justifyContent: "center", flexWrap: "wrap" }}>
        <AgregarDeudaV2 />
        <Link className="mk-pl" href={hrefAdministrar}>
          Pagos y calculadora
        </Link>
      </div>
    </PantallaV2>
  );
}
