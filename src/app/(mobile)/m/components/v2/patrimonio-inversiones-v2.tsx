import Link from "next/link";
import type { ReactNode } from "react";

import { AyudaDePrecio } from "@/modules/wealth/components/nota-de-precio";

import type { PatrimonioInversionesDatos } from "../../lib/patrimonio-inversiones-datos";
import { POSICIONES_A_LA_VISTA } from "../../lib/patrimonio-inversiones-v2";
import { CifraGrandeV2, IconoV2, PantallaV2 } from "./pantalla-v2";
import { PosicionRenglonV2 } from "./posicion-v2";
import { PosicionTocableV2 } from "./posicion-tocable-v2";
import { VerLasPosicionesV2 } from "./ver-las-posiciones-v2";
import { vistasDe } from "./vistas-v2";
import { GraficoExplorableV2 } from "./grafico-explorable-v2";

const CLASE_DE_VEREDICTO = { pos: "mk-pos", neg: "mk-neg", neutro: "mk-info" } as const;
/** La flecha de tendencia del mockup, y la misma hacia abajo. */
const FLECHA = {
  sube: "M3 17l6-6 4 4 8-8M15 7h6v6",
  baja: "M3 7l6 6 4-4 8 8M15 17h6v-6",
} as const;

/**
 * Patrimonio · Inversiones de `/m` v2: el mockup `Patrimonio-Inversiones.dc.html`, con su marcado
 * y sus clases. De servidor; lo único de cliente es la hoja de «Ver las N».
 */
export function PatrimonioInversionesV2({
  datos,
  fmt,
  inicial,
  hrefAdministrar,
  capsula,
}: {
  datos: PatrimonioInversionesDatos;
  fmt: (n: number) => string;
  /** La inicial de la persona, para el botón de cuenta. */
  inicial: string;
  /** Donde se registran y se editan las posiciones, las compras, las ventas y los aportes. */
  hrefAdministrar: string;
  /** El chip «¿Por qué…?» de hoy, si toca (`capsulasEnabled`). */
  capsula?: ReactNode;
}) {
  const { vm, aportables, hoyISO } = datos;
  const f = vm.frenteAAportes;
  const q = vm.enQueEsta;
  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Patrimonio"
      etiquetaVistas="Vistas de Patrimonio"
      vistas={vistasDe("patrimonio", "inversiones")}
      derecha={
        <Link className="mk-ib mk-av" href="/m/perfil" aria-label="Cuenta y configuración">
          {inicial}
        </Link>
      }
    >
      <div className="mk-hero" data-patrimonio-inversiones-v2>
        <div className="mk-lb">Valor de tus inversiones</div>
        <CifraGrandeV2 texto={fmt(vm.valor)} />
        <div className={`mk-vd ${CLASE_DE_VEREDICTO[vm.veredicto.tono]}`}>
          {vm.veredicto.flecha ? <IconoV2 chico d={FLECHA[vm.veredicto.flecha]} /> : null}
          {vm.veredicto.texto}
        </div>
      </div>

      {f ? (
        <div className="mk-card" data-valor-frente-a-aportes>
          <div className="mk-r mk-sp">
            <h2 className="mk-h2">Valor frente a aportes</h2>
            {f.trazo ? (
              <div className="mk-r" style={{ gap: 12 }}>
                <span className="mk-r mk-note" style={{ gap: 5 }}>
                  <i className="mk-dt" style={{ background: "var(--accent)" }} />
                  Valor
                </span>
                <span className="mk-r mk-note" style={{ gap: 5 }}>
                  <i className="mk-dt" style={{ background: "var(--dim)" }} />
                  Aportado
                </span>
              </div>
            ) : null}
          </div>
          {f.trazo ? (
            <GraficoExplorableV2 className="mk-ch" nombre="inversiones" puntos={f.trazo.explorar}>
              <svg viewBox="0 0 318 120" role="img" aria-label={f.trazo.descripcion}>
                <path className="mk-gr" d="M0 20H318M0 65H318M0 110H318" />
                <path className="mk-ld" d={f.trazo.aportado} />
              </svg>
              <div className="mk-rv">
                <svg viewBox="0 0 318 120" aria-hidden="true">
                  <path className="mk-ar" d={f.trazo.area} />
                  <path className="mk-ln" d={f.trazo.valor} />
                  <circle className="mk-dot" cx={f.trazo.punto.x} cy={f.trazo.punto.y} r="5" />
                </svg>
              </div>
            </GraficoExplorableV2>
          ) : null}
          <p className="mk-note">{f.nota}</p>
        </div>
      ) : null}

      {q ? (
        <div className="mk-card" style={{ padding: "14px 16px 6px", gap: 10 }} data-en-que-esta>
          <div className="mk-r mk-sp">
            <div className="mk-r" style={{ gap: 6 }}>
              <h2 className="mk-h2">En qué está</h2>
              {q.posiciones.slice(0, POSICIONES_A_LA_VISTA).some((p) => p.precioConHora) ? (
                <AyudaDePrecio label="Por qué hay precios con hora" />
              ) : null}
            </div>
            {q.verTodas ? (
              <VerLasPosicionesV2 rotulo={q.verTodas} posiciones={q.posiciones} />
            ) : null}
          </div>
          {q.tramos.length > 0 ? (
            <div className="mk-stk" role="img" aria-label={q.descripcion}>
              {q.tramos.map((t) => (
                <i key={t.etiqueta} style={{ width: `${t.ancho}%`, background: t.color }} />
              ))}
            </div>
          ) : null}
          <div className="mk-rows">
            {q.posiciones.slice(0, POSICIONES_A_LA_VISTA).map((p) =>
              aportables?.[p.id] && hoyISO ? (
                // Con la posición guardada a mano, el renglón se toca y abre su hoja de aporte.
                <PosicionTocableV2
                  posicion={p}
                  aportable={aportables[p.id]!}
                  hoyISO={hoyISO}
                  key={p.id}
                />
              ) : (
                <PosicionRenglonV2 posicion={p} key={p.id} />
              ),
            )}
          </div>
        </div>
      ) : null}

      {vm.vacio ? (
        <div className="mk-card" data-sin-inversiones>
          <b>{vm.vacio.titulo}</b>
          <span className="mk-note">{vm.vacio.nota}</span>
        </div>
      ) : null}

      {capsula}

      {/* Lo que el mockup no dibuja y la app ya hacía: registrar y editar una posición, anotarle
          una venta, un dividendo o una alerta. Queda a un toque, como píldora del mismo mockup
          (aportarle está en el renglón de cada posición). */}
      <div className="mk-r" style={{ justifyContent: "center" }}>
        <Link className="mk-pl" href={hrefAdministrar}>
          Administrar inversiones
        </Link>
      </div>
    </PantallaV2>
  );
}
