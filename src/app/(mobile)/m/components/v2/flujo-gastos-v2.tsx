import Link from "next/link";
import type { ReactNode } from "react";

import type { FlujoGastosV2 as FlujoGastosVM } from "../../lib/flujo-gastos-v2";
import type { SelectorDeMes } from "../../lib/flujo-resumen-v2";
import { CifraGrandeV2, IconoV2, PantallaV2 } from "./pantalla-v2";
import { SelectorDeMesV2 } from "./selector-de-mes-v2";
import { vistasDe } from "./vistas-v2";

const CLASE_DE_VEREDICTO = {
  pos: "mk-pos",
  neg: "mk-neg",
  aviso: "mk-warn",
  neutro: "mk-info",
} as const;

/**
 * Flujo · Gastos de `/m` v2: el mockup `Flujo-Gastos.dc.html`, con su marcado y sus clases. De
 * servidor y sin librería de gráficos: el mapa son enlaces con la caja que les dio
 * `flujoGastosV2`.
 */
export function FlujoGastosV2({
  vm,
  selector,
  fmt,
  hrefSobres,
  rutaDeSobre,
  capsula,
}: {
  vm: FlujoGastosVM;
  selector: SelectorDeMes;
  fmt: (n: number) => string;
  /** «Ver los N» y «Administrar sobres»: donde se crean y se administran los sobres. */
  hrefSobres: string;
  /** La ruta del detalle de un sobre; tocar una caja o un renglón lleva a `<ruta>/<id>`. */
  rutaDeSobre: string;
  /** El chip «¿Por qué…?» de hoy, si toca (`capsulasEnabled`). */
  capsula?: ReactNode;
}) {
  const tono = vm.veredicto.tono;
  // «Otros» junta varios sobres y lo sin categoría no es un sobre: esos dos van a la lista.
  const hrefDe = (id: string) =>
    id === "otros" || id === "sin_categoria"
      ? hrefSobres
      : `${rutaDeSobre}/${encodeURIComponent(id)}`;

  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Flujo"
      etiquetaVistas="Vistas de Flujo"
      vistas={vistasDe("flujo", "gastos")}
      derecha={<SelectorDeMesV2 selector={selector} />}
    >
      <div className="mk-hero" data-flujo-gastos-v2>
        <div className="mk-lb">{vm.etiqueta}</div>
        <CifraGrandeV2 texto={fmt(vm.gastado)} />
        <div className={`mk-vd ${CLASE_DE_VEREDICTO[tono]}`}>
          <IconoV2 chico d={tono === "pos" ? "M5 12l5 5 9-10" : "M12 8v5M12 16.5v.5"}>
            {tono === "pos" ? null : <circle cx="12" cy="12" r="9" />}
          </IconoV2>
          {vm.veredicto.texto}
        </div>
      </div>

      {vm.mapa.length > 0 ? (
        <div className="mk-card" data-en-que-se-fue>
          <div className="mk-r mk-sp">
            <h2 className="mk-h2">En qué se fue</h2>
            <span className="mk-note">Tocá un sobre para abrirlo</span>
          </div>
          <div className="mk-tmap">
            {vm.mapa.map((c) => (
              <Link
                key={c.id}
                href={hrefDe(c.id)}
                className={c.oscuro ? "mk-tmc mk-dk" : "mk-tmc"}
                aria-label={c.descripcion}
                style={{
                  left: `${c.izquierda}%`,
                  top: `${c.arriba}%`,
                  width: `${c.ancho}%`,
                  height: `${c.alto}%`,
                  background: c.color,
                  animationDelay: c.retraso ? `${c.retraso}s` : undefined,
                  padding: c.angosta ? "8px 7px" : undefined,
                }}
              >
                {c.rotulo === "nada" ? null : (
                  <>
                    <span>{c.nombre}</span>
                    <b style={c.rotulo === "corto" ? { fontSize: 11 } : undefined}>{c.monto}</b>
                  </>
                )}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {vm.sobres.length > 0 ? (
        <div className="mk-card" style={{ gap: 4 }} data-sobres>
          <div className="mk-r mk-sp">
            <h2 className="mk-h2">Sobres que piden atención</h2>
            {vm.cuantosSobres > vm.sobres.length ? (
              <Link className="mk-lk" href={hrefSobres}>
                Ver los {vm.cuantosSobres}
              </Link>
            ) : null}
          </div>
          {vm.sobres.map((s) => (
            <Link className="mk-col" href={hrefDe(s.id)} style={{ padding: "5px 0" }} key={s.id}>
              <span className="mk-r mk-sp">
                <b>{s.nombre}</b>
                {s.pasado ? (
                  <span className="mk-chip mk-neg">{s.detalle}</span>
                ) : (
                  <span className="mk-note">{s.detalle}</span>
                )}
              </span>
              <span className="mk-bar">
                <i
                  style={{
                    width: `${s.barra}%`,
                    background: s.pasado ? "var(--c5)" : undefined,
                  }}
                />
                {!s.pasado && vm.marcaHoy !== null ? (
                  <u style={{ left: `${vm.marcaHoy}%` }} />
                ) : null}
              </span>
            </Link>
          ))}
        </div>
      ) : null}

      {capsula}

      {/* Lo que el mockup no dibuja y la app ya hacía: crear un sobre, cambiarle el presupuesto,
          registrar en él. Queda a un toque, como píldora del mismo mockup. */}
      <div className="mk-r" style={{ justifyContent: "center" }}>
        <Link className="mk-pl" href={hrefSobres}>
          Administrar sobres
        </Link>
      </div>
    </PantallaV2>
  );
}
