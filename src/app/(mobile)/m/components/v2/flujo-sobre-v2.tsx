import Link from "next/link";

import "../../mockup-v2.css";
import "../../mockup-v2-vivo.css";
import "../../tokens-semanticos-v2.css";
import "../../direccion-c-v2.css";
import "../../estados-v2.css";
import "../../movimiento-v2.css";

import type { AjusteDelSobre } from "../../lib/ajuste-de-sobre";
import { LIENZO_DEL_SOBRE, type FlujoSobreV2 as FlujoSobreVM } from "../../lib/flujo-sobre-v2";
import { AjustarSobreV2 } from "./ajustar-sobre-v2";
import { CifraGrandeV2, IconoV2 } from "./pantalla-v2";
import { GraficoExplorableV2 } from "./grafico-explorable-v2";

const CLASE_DE_VEREDICTO = {
  pos: "mk-pos",
  neg: "mk-neg",
  aviso: "mk-warn",
  neutro: "mk-info",
} as const;

/**
 * Flujo · Sobre de `/m` v2: el mockup `Flujo-Sobre.dc.html`, con su marcado y sus clases. Es una
 * página hija (sin vistas de núcleo): se llega tocando un sobre y se vuelve a Gastos.
 */
export function FlujoSobreV2({
  vm,
  fmt,
  hrefVolver,
  hrefBalancear,
  hrefMovimientos,
  ajuste = null,
}: {
  vm: FlujoSobreVM;
  fmt: (n: number) => string;
  hrefVolver: string;
  /** La pantalla anterior, para lo que no es un sobre de gasto (sin `ajuste`). */
  hrefBalancear: string;
  hrefMovimientos: string;
  /** Con esto, «Ajustar» / «Balancear» abre su hoja acá: cambiar el límite o mover desde otro. */
  ajuste?: AjusteDelSobre | null;
}) {
  const { ancho, alto, base } = LIENZO_DEL_SOBRE;
  const g = vm.grafico;
  // En el mockup un sobre pasado se dibuja en rojo (`--c5`); uno en orden, en el verde de siempre.
  const color = vm.pasado ? "var(--c5)" : undefined;
  const tono = vm.veredicto.tono;

  return (
    <div className="mk-ph mk-app" data-pantalla-v2 data-flujo-sobre-v2>
      <main className="mk-sc">
        <div className="mk-r mk-sp">
          <div className="mk-r" style={{ gap: 12 }}>
            <Link className="mk-ib" href={hrefVolver} aria-label="Volver a Gastos">
              <IconoV2 d="M15 6l-6 6 6 6" />
            </Link>
            <span className="mk-ey">Flujo · Gastos</span>
          </div>
          {ajuste ? (
            <AjustarSobreV2 ajuste={ajuste} pasado={vm.pasado} />
          ) : (
            <Link className={vm.pasado ? "mk-pl mk-go" : "mk-pl"} href={hrefBalancear}>
              {vm.pasado ? "Balancear" : "Ajustar"}
            </Link>
          )}
        </div>

        <div className="mk-hero">
          <h1 className="mk-h3">{vm.nombre}</h1>
          <div className="mk-lb">{vm.etiqueta}</div>
          <CifraGrandeV2 texto={fmt(vm.gastado)} />
          <div className={`mk-vd ${CLASE_DE_VEREDICTO[tono]}`}>
            {tono === "pos" ? (
              <IconoV2 chico d="M5 12l5 5 9-10" />
            ) : tono === "neg" ? (
              <IconoV2 chico d="M12 3l10 18H2zM12 10v5M12 18v.4" />
            ) : (
              <IconoV2 chico d="M12 8v5M12 16.5v.5">
                <circle cx="12" cy="12" r="9" />
              </IconoV2>
            )}
            {vm.veredicto.texto}
          </div>
        </div>

        {g ? (
          <div className="mk-card" data-como-se-lleno>
            <div className="mk-r mk-sp">
              <h2 className="mk-h2">Cómo se fue llenando</h2>
              <div className="mk-r" style={{ gap: 12 }} aria-hidden="true">
                <span className="mk-r mk-note" style={{ gap: 5 }}>
                  <i className="mk-dt" style={{ background: color ?? "var(--accent)" }} />
                  Real
                </span>
                {g.ideal ? (
                  <span className="mk-r mk-note" style={{ gap: 5 }}>
                    <i className="mk-dt" style={{ background: "var(--dim)" }} />
                    Ideal
                  </span>
                ) : null}
              </div>
            </div>
            <GraficoExplorableV2 className="mk-ch" nombre="sobre" puntos={g.explorar}>
              <svg viewBox={`0 0 ${ancho} ${alto}`} role="img" aria-label={g.descripcion}>
                <path className="mk-gr" d={`M0 ${base}H${ancho}`} />
                {g.limiteY !== null ? (
                  <path
                    className="mk-gr"
                    d={`M0 ${g.limiteY}H${ancho}`}
                    style={{
                      stroke: color ?? "var(--accent)",
                      strokeDasharray: "6 5",
                      opacity: 0.7,
                    }}
                  />
                ) : null}
                {g.ideal ? <path className="mk-ld" d={g.ideal} /> : null}
              </svg>
              <div className="mk-rv">
                <svg viewBox={`0 0 ${ancho} ${alto}`} aria-hidden="true">
                  <path className="mk-ar" d={g.area} style={color ? { fill: color } : undefined} />
                  <path
                    className="mk-ln"
                    d={g.linea}
                    style={color ? { stroke: color } : undefined}
                  />
                  <circle
                    className="mk-dot"
                    cx={g.punto.x}
                    cy={g.punto.y}
                    r="5"
                    style={color ? { stroke: color } : undefined}
                  />
                </svg>
              </div>
            </GraficoExplorableV2>
            <div className="mk-r mk-sp mk-mono" aria-hidden="true">
              {g.eje.map((d) => (
                <span key={d.texto} className={d.hoy ? (vm.pasado ? "mk-tn" : "mk-tp") : undefined}>
                  {d.texto}
                </span>
              ))}
            </div>
            {vm.inusual ? (
              <div className="mk-r" style={{ alignItems: "flex-start" }} data-inusual>
                <span className="mk-chip mk-warn">Inusual</span>
                <span className="mk-note mk-gr1">{vm.inusual}</span>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="mk-card" style={{ padding: "12px 16px 6px", gap: 2 }} data-donde-mas>
          <div className="mk-r mk-sp">
            <h2 className="mk-h2">Dónde más</h2>
            <Link className="mk-lk" href={hrefMovimientos}>
              {vm.movimientos}
            </Link>
          </div>
          {vm.comercios.length > 0 ? (
            <div className="mk-rows">
              {vm.comercios.map((c) => (
                <div className="mk-row" key={c.clave}>
                  <div className="mk-t">
                    <b>{c.nombre}</b>
                    <span>{c.detalle}</span>
                  </div>
                  <div className="mk-a">{c.monto}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mk-note" style={{ padding: "8px 0 10px" }}>
              Los movimientos de este sobre no tienen comercio anotado.
            </p>
          )}
        </div>
      </main>
      <div className="mk-fd" />
    </div>
  );
}
