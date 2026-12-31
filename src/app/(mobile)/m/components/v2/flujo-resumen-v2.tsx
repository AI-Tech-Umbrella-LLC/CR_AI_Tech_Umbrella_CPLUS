import type { Liquidez } from "../../lib/ajuste-de-liquidez";
import { AjustarLiquidezV2 } from "./ajustar-liquidez-v2";
import Link from "next/link";
import type { ReactNode } from "react";

import type { FlujoResumenV2 as FlujoResumenVM, SelectorDeMes } from "../../lib/flujo-resumen-v2";
import { CifraGrandeV2, IconoV2, PantallaV2 } from "./pantalla-v2";
import { SelectorDeMesV2 } from "./selector-de-mes-v2";
import { vistasDe } from "./vistas-v2";
import { puntosDeBarras } from "../../lib/explorar-v2";
import { GraficoExplorableV2 } from "./grafico-explorable-v2";

const CLASE_DE_VEREDICTO = { pos: "mk-pos", neg: "mk-neg", neutro: "mk-info" } as const;

/**
 * Flujo · Resumen de `/m` v2: el mockup `Flujo-Resumen.dc.html`, con su marcado y sus clases. De
 * servidor y sin librería de gráficos; lo único de cliente es el selector de mes.
 */
export function FlujoResumenV2({
  vm,
  selector,
  fmt,
  hrefRecurrentes,
  hrefAdministrar,
  liquidez,
  semana,
}: {
  vm: FlujoResumenVM;
  selector: SelectorDeMes;
  /** Con qué se escribe el balance (la moneda de visualización). */
  fmt: (n: number) => string;
  /** La pantalla de Recurrentes, si ya existe: a ella lleva «Ver los N». */
  hrefRecurrentes: string | null;
  /** La pantalla de siempre: la lectura de la base y la presión financiera, mientras no se porten. */
  hrefAdministrar: string;
  /** El saldo de la liquidez, para fijarlo o ajustarlo desde su hoja. */
  liquidez?: Liquidez;
  /** La fila «Tu semana», cuando su bandera está encendida. */
  semana?: ReactNode;
}) {
  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Flujo"
      etiquetaVistas="Vistas de Flujo"
      vistas={vistasDe("flujo", "resumen")}
      derecha={<SelectorDeMesV2 selector={selector} />}
    >
      <div className="mk-hero" data-flujo-resumen-v2>
        <div className="mk-lb">{vm.etiqueta}</div>
        <CifraGrandeV2 texto={fmt(vm.balance)} />
        <div className={`mk-vd ${CLASE_DE_VEREDICTO[vm.veredicto.tono]}`}>
          <IconoV2 chico d={vm.veredicto.tono === "pos" ? "M5 12l5 5 9-10" : "M12 8v5M12 16.5v.5"}>
            {vm.veredicto.tono === "pos" ? null : <circle cx="12" cy="12" r="9" />}
          </IconoV2>
          {vm.veredicto.texto}
        </div>
      </div>

      {semana}

      <div className="mk-card" data-avances>
        <div className="mk-col">
          <div className="mk-r mk-sp">
            <b>Ingresos</b>
            <span className="mk-note">
              <span className="mk-num" style={{ color: "var(--text)" }}>
                {vm.ingresos.real}
              </span>
              {vm.ingresos.de ? ` de ${vm.ingresos.de}` : null}
              {vm.ingresos.desvio ? (
                <span className={`mk-chip ${vm.ingresos.desvio.tono}`} style={{ marginLeft: 8 }}>
                  {vm.ingresos.desvio.texto}
                </span>
              ) : null}
            </span>
          </div>
          <div className="mk-bar">
            <i style={{ width: `${vm.ingresos.barra}%` }} />
          </div>
        </div>
        <div className="mk-col">
          <div className="mk-r mk-sp">
            <b>Gastos</b>
            <span className="mk-note">
              <span className="mk-num" style={{ color: "var(--text)" }}>
                {vm.gastos.real}
              </span>
              {vm.gastos.de ? ` de ${vm.gastos.de}` : null}
              {vm.gastos.desvio ? (
                <span className={`mk-chip ${vm.gastos.desvio.tono}`} style={{ marginLeft: 8 }}>
                  {vm.gastos.desvio.texto}
                </span>
              ) : null}
            </span>
          </div>
          <div className="mk-bar">
            <i style={{ width: `${vm.gastos.barra}%`, background: "var(--c2)" }} />
            {vm.gastos.marcaHoy !== null ? <u style={{ left: `${vm.gastos.marcaHoy}%` }} /> : null}
          </div>
        </div>
        {vm.gastos.marcaHoy !== null ? (
          <p className="mk-note">La marca negra es el día de hoy dentro del mes.</p>
        ) : null}
      </div>

      <div className="mk-card">
        <div className="mk-r mk-sp">
          <h2 className="mk-h2">Últimos 6 meses</h2>
          <div className="mk-r" style={{ gap: 12 }} aria-hidden="true">
            <span className="mk-r mk-note" style={{ gap: 5 }}>
              <i className="mk-dt" style={{ background: "var(--accent)" }} />
              Entra
            </span>
            <span className="mk-r mk-note" style={{ gap: 5 }}>
              <i className="mk-dt" style={{ background: "var(--c2)" }} />
              Sale
            </span>
          </div>
        </div>
        <GraficoExplorableV2
          className="mkv-explorable"
          nombre="seis-meses"
          puntos={puntosDeBarras(
            vm.meses.map((m) => ({
              clave: m.mes,
              alto: Math.max(m.entra, m.sale),
              texto: m.texto,
            })),
          )}
        >
          <div className="mk-vb" style={{ height: 84 }} role="img" aria-label={vm.descripcion}>
            {vm.meses.map((m) => (
              <div key={m.mes}>
                <i
                  style={{
                    height: `${m.entra}%`,
                    background: "var(--accent)",
                    opacity: m.enCurso ? 0.5 : undefined,
                  }}
                />
                <i
                  style={{
                    height: `${m.sale}%`,
                    background: "var(--c2)",
                    opacity: m.enCurso ? 0.5 : undefined,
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
          {vm.meses.map((m) => (
            <span key={m.mes}>{m.etiqueta}</span>
          ))}
        </div>
      </div>

      {vm.compromisos ? (
        <div className="mk-card" style={{ padding: "12px 16px 6px", gap: 2 }} data-compromisos>
          <div className="mk-r mk-sp">
            <h2 className="mk-h2">Compromisos que faltan</h2>
            {hrefRecurrentes && vm.compromisos.cuantos > vm.compromisos.filas.length ? (
              <Link className="mk-lk" href={hrefRecurrentes}>
                Ver los {vm.compromisos.cuantos}
              </Link>
            ) : null}
          </div>
          {vm.compromisos.filas.length > 0 ? (
            <div className="mk-rows">
              {vm.compromisos.filas.map((c) => (
                <div className="mk-row" key={c.id}>
                  <div className="mk-t">
                    <b>{c.nombre}</b>
                    <span>{c.cuando}</span>
                  </div>
                  <div className="mk-a">{c.monto}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mk-note" style={{ padding: "8px 0 10px" }}>
              No queda ninguno por pagar este mes.
            </p>
          )}
        </div>
      ) : null}

      {/* Lo que el mockup no dibuja y la app ya hacía: el ajuste de la liquidez (en su hoja) y, en
          la pantalla anterior, la lectura de la base y la presión financiera. El presupuesto contra
          lo real, con su desvío, ya está arriba (ola 1 del doc 24). */}
      <div className="mk-r" style={{ justifyContent: "center", flexWrap: "wrap" }}>
        {liquidez ? <AjustarLiquidezV2 liquidez={liquidez} /> : null}
        <Link className="mk-pl" href={hrefAdministrar}>
          {liquidez ? "Presupuesto" : "Presupuesto y liquidez"}
        </Link>
      </div>
    </PantallaV2>
  );
}
