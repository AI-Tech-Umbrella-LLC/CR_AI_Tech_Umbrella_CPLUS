import Link from "next/link";
import type { ReactNode } from "react";

import type { PlanesFondosDatos } from "../../lib/planes-fondos-datos";
import { AyudaV2 } from "./ayuda-v2";
import { MisGastosDelAnoV2 } from "./mis-gastos-del-ano-v2";
import { IconoV2, PantallaV2 } from "./pantalla-v2";
import { vistasDe } from "./vistas-v2";

const CLASE_DE_VEREDICTO = { pos: "mk-pos", info: "mk-info", neutro: "mk-info" } as const;

/**
 * Planes · Fondos de `/m` v2: el mockup `Planes-Fondos.dc.html`, con su marcado y sus clases. De
 * servidor: las celdas de los meses y las barras se las dio `planesFondosV2`.
 */
export function PlanesFondosV2({
  datos,
  inicial,
  hrefAdministrar,
  capsula,
}: {
  datos: PlanesFondosDatos;
  /** La inicial de la persona, para el botón de cuenta. */
  inicial: string;
  /** Donde se crean los fondos y se les aporta. */
  hrefAdministrar: string;
  /** El chip «¿Por qué…?» de hoy, si toca (`capsulasEnabled`). */
  capsula?: ReactNode;
}) {
  const { vm } = datos;
  const columnas = `repeat(${vm.meses?.celdas.length ?? 1},minmax(0,1fr))`;
  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Planes"
      etiquetaVistas="Vistas de Planes"
      vistas={vistasDe("planes", "fondos")}
      derecha={
        <Link className="mk-ib mk-av" href="/m/perfil" aria-label="Cuenta y configuración">
          {inicial}
        </Link>
      }
    >
      <div className="mk-hero" data-planes-fondos-v2>
        <div className="mk-lb">
          Tu fondo de emergencia cubre{" "}
          <AyudaV2 titulo="Cómo se calcula">{vm.comoSeCalcula}</AyudaV2>
        </div>
        <div className="mk-big">
          {vm.cubre ?? "—"}{" "}
          <span className="mk-tm" style={{ fontSize: 26 }}>
            meses
          </span>
        </div>
        <div className={`mk-vd ${CLASE_DE_VEREDICTO[vm.veredicto.tono]}`}>
          {vm.veredicto.tono === "pos" ? <IconoV2 chico d="M5 12l5 5 9-10" /> : null}
          {vm.veredicto.texto}
        </div>
      </div>

      {vm.meses ? (
        <div className="mk-card" data-meses-cubiertos>
          <div className="mk-r mk-sp">
            <h2 className="mk-h2">Meses de gastos cubiertos</h2>
            <span className="mk-note">{vm.meses.nota}</span>
          </div>
          <div
            style={{ display: "grid", gridTemplateColumns: columnas, gap: 6 }}
            role="img"
            aria-label={vm.meses.descripcion}
          >
            {vm.meses.celdas.map((lleno, i) => (
              <div
                className="mk-bar"
                key={i}
                style={{
                  height: 36,
                  borderRadius: 10,
                  overflow: lleno > 0 ? "hidden" : undefined,
                }}
              >
                {lleno > 0 ? (
                  <i
                    style={{
                      width: `${lleno}%`,
                      borderRadius: 0,
                      animationDelay: i > 0 ? `${(i * 0.08).toFixed(2)}s` : undefined,
                    }}
                  />
                ) : null}
              </div>
            ))}
          </div>
          <div
            className="mk-mono mk-c"
            style={{ display: "grid", gridTemplateColumns: columnas, gap: 6 }}
            aria-hidden="true"
          >
            {vm.meses.celdas.map((_, i) => (
              <span key={i}>{i + 1}</span>
            ))}
          </div>
        </div>
      ) : null}

      {vm.fondos.length > 0 ? (
        <div className="mk-card" style={{ gap: 16 }} data-fondos>
          {vm.fondos.map((f) => (
            <div className="mk-col" style={{ gap: 8 }} key={f.id} data-fondo={f.id}>
              <div className="mk-r mk-sp">
                <b>{f.nombre}</b>
                <span className="mk-num">{f.monto}</span>
              </div>
              <div className="mk-bar" role="img" aria-label={`${f.avance} % de ${f.nombre}`}>
                {f.avance > 0 ? (
                  <i style={{ width: `${f.avance}%`, background: f.color ?? undefined }} />
                ) : null}
              </div>
              <div className="mk-r mk-sp mk-note">
                <span>{f.detalle}</span>
                {f.urgente ? (
                  <span className="mk-chip mk-warn">{f.cuando}</span>
                ) : (
                  <span>{f.cuando}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {vm.vacio ? (
        <div className="mk-card" data-sin-fondos>
          <b>{vm.vacio.titulo}</b>
          <span className="mk-note">{vm.vacio.nota}</span>
        </div>
      ) : null}

      {capsula}

      {/* Lo que el mockup no dibuja y la app ya hacía: crear un fondo, aportarle, elegir cuántos
          meses cubre el de paz. Queda a un toque, como píldora del mismo mockup. Al lado, el
          camino fácil para los gastos que llegan una vez al año. */}
      <div className="mk-r" style={{ justifyContent: "center", flexWrap: "wrap" }}>
        <MisGastosDelAnoV2
          moneda={datos.moneda}
          hoyISO={datos.hoyISO}
          nombresDeFondos={datos.nombresDeFondos}
        />
        <Link className="mk-pl" href={hrefAdministrar}>
          Administrar fondos
        </Link>
      </div>
    </PantallaV2>
  );
}
