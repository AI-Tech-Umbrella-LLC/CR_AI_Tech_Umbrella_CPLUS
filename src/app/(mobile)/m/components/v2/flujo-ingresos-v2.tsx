import type { FuenteEditable } from "../../lib/gestion-de-fuente";
import type { CategoryNode } from "@/modules/financial-base/services/categories-service";
import { AgregarFuenteV2 } from "./agregar-fuente-v2";
import { FuenteV2 } from "./fuente-v2";
import Link from "next/link";
import type { ReactNode } from "react";

import type { FlujoIngresosV2 as FlujoIngresosVM } from "../../lib/flujo-ingresos-v2";
import type { SelectorDeMes } from "../../lib/flujo-resumen-v2";
import { AyudaV2 } from "./ayuda-v2";
import { CifraGrandeV2, IconoV2, PantallaV2 } from "./pantalla-v2";
import { SelectorDeMesV2 } from "./selector-de-mes-v2";
import { vistasDe } from "./vistas-v2";
import { puntosDeBarras } from "../../lib/explorar-v2";
import { GraficoExplorableV2 } from "./grafico-explorable-v2";

const CLASE_DE_VEREDICTO = {
  pos: "mk-pos",
  info: "mk-info",
  aviso: "mk-warn",
  neutro: "mk-info",
} as const;
const CLASE_DE_CHIP = { pos: "mk-pos", warn: "mk-warn", neu: "mk-neu" } as const;
const CLASE_DE_BURBUJA = { pos: "mk-bub mk-pos", info: "mk-bub mk-info" } as const;

/** Los íconos de las fuentes, con las formas exactas del mockup (lienzo de 24). */
function IconoDeFuente({ icono }: { icono: "maletin" | "rayo" | "casa" }) {
  if (icono === "maletin")
    return (
      <IconoV2>
        <rect x="3" y="7" width="18" height="13" rx="3" />
        <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
      </IconoV2>
    );
  return (
    <IconoV2 d={icono === "rayo" ? "M13 2L4 14h7l-1 8 9-12h-7z" : "M3 11l9-8 9 8M5 10v10h14V10"} />
  );
}

/**
 * Flujo · Ingresos de `/m` v2: el mockup `Flujo-Ingresos.dc.html`, con su marcado y sus clases. De
 * servidor y sin librería de gráficos; lo único de cliente es el selector de mes.
 */
export function FlujoIngresosV2({
  vm,
  selector,
  fmt,
  hrefAdministrar,
  editables,
  incomeTree,
  hoyISO,
  repartir,
  capsula,
}: {
  vm: FlujoIngresosVM;
  selector: SelectorDeMes;
  fmt: (n: number) => string;
  /** La pantalla de siempre: cambiar la frecuencia y copiar las fuentes del mes anterior. */
  hrefAdministrar: string;
  /** Las fuentes del mes en curso por su clave, para anotar lo recibido o corregirlas. */
  editables?: Record<string, FuenteEditable>;
  /** Las subcategorías de ingreso, para agregar una fuente en su hoja (solo el mes en curso). */
  incomeTree?: CategoryNode[];
  hoyISO?: string;
  /** Día de pago: los ingresos del mes para repartir. Sin la bandera no llega nada. */
  repartir?: ReactNode;
  /** El chip «¿Por qué…?» de hoy, si toca (`capsulasEnabled`). */
  capsula?: ReactNode;
}) {
  const tono = vm.veredicto.tono;

  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Flujo"
      etiquetaVistas="Vistas de Flujo"
      vistas={vistasDe("flujo", "ingresos")}
      derecha={<SelectorDeMesV2 selector={selector} />}
    >
      <div className="mk-hero" data-flujo-ingresos-v2>
        <div className="mk-lb">{vm.etiqueta}</div>
        <CifraGrandeV2 texto={fmt(vm.recibido)} />
        <div className={`mk-vd ${CLASE_DE_VEREDICTO[tono]}`}>
          {tono === "pos" ? (
            <IconoV2 chico d="M5 12l5 5 9-10" />
          ) : tono === "info" ? (
            <IconoV2 chico>
              <rect x="3" y="5" width="18" height="16" rx="3" />
              <path d="M3 10h18M8 3v4M16 3v4" />
            </IconoV2>
          ) : (
            <IconoV2 chico d="M12 8v5M12 16.5v.5">
              <circle cx="12" cy="12" r="9" />
            </IconoV2>
          )}
          {vm.veredicto.texto}
        </div>
      </div>

      {vm.tramos.length > 0 ? (
        <div className="mk-card" data-de-donde>
          <div className="mk-r mk-sp">
            <h2 className="mk-h2">De dónde viene</h2>
            {vm.avance ? <span className="mk-note">{vm.avance}</span> : null}
          </div>
          <div className="mk-stk" role="img" aria-label={vm.descripcionDeTramos}>
            {vm.tramos.map((t) => (
              <i key={t.nombre} style={{ width: `${t.ancho}%`, background: t.color }} />
            ))}
          </div>
          <div className="mk-r" style={{ gap: 14 }} data-leyenda aria-hidden="true">
            {vm.tramos.map((t) => (
              <span className="mk-r mk-note" style={{ gap: 5 }} key={t.nombre}>
                <i
                  className="mk-dt"
                  style={{
                    background: t.color,
                    boxShadow: t.pendiente ? "0 0 0 1px var(--dim)" : undefined,
                  }}
                />
                {t.nombre}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {vm.filas.length > 0 ? (
        <div className="mk-card" style={{ padding: "6px 16px" }} data-fuentes>
          <div className="mk-rows">
            {vm.filas.map((f) => {
              const contenido = (
                <>
                  <span className={f.tono ? CLASE_DE_BURBUJA[f.tono] : "mk-bub"}>
                    <IconoDeFuente icono={f.icono} />
                  </span>
                  <span className="mk-t">
                    <b>{f.nombre}</b>
                    <span>{f.detalle}</span>
                  </span>
                  <span className={f.tono ? "mk-a" : "mk-a mk-tm"}>{f.monto}</span>
                </>
              );
              const editable = editables?.[f.clave];
              // Con la línea del mes a mano, el renglón se toca y abre su hoja.
              return editable && hoyISO ? (
                <FuenteV2 key={f.clave} fuente={editable} hoyISO={hoyISO}>
                  {contenido}
                </FuenteV2>
              ) : (
                <div className="mk-row" key={f.clave}>
                  {contenido}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {repartir}

      {capsula}

      <div className="mk-card" data-estabilidad>
        <div className="mk-r mk-sp">
          <div className="mk-r">
            <h2 className="mk-h2">Qué tan estable es</h2>
            <AyudaV2 titulo="Qué tan estable es tu ingreso">{vm.queEsEstabilidad}</AyudaV2>
          </div>
          <span className={`mk-chip ${CLASE_DE_CHIP[vm.estabilidad.tono]}`}>
            {vm.estabilidad.texto}
          </span>
        </div>
        <GraficoExplorableV2
          className="mkv-explorable"
          nombre="ingresos"
          puntos={puntosDeBarras(
            vm.meses.map((m) => ({ clave: m.mes, alto: m.alto, texto: m.texto })),
          )}
        >
          <div
            className="mk-vb"
            style={{ height: 56 }}
            role="img"
            aria-label={vm.descripcionDeMeses}
          >
            {vm.meses.map((m) => (
              <div key={m.mes}>
                {/* Un mes sin ingresos deja su lugar marcado con una línea de base; uno con muy
                    poco se sigue viendo como barra, más alta que esa línea. */}
                <i
                  style={
                    m.alto > 0
                      ? {
                          height: `${m.alto}%`,
                          minHeight: 5,
                          background: "var(--accent)",
                          opacity: m.enCurso ? 0.5 : undefined,
                        }
                      : { height: 2, background: "var(--dim)" }
                  }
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

      {/* Agregar una fuente, en su hoja (ola 2 del doc 24); anotar lo recibido, corregirla y
          borrarla, en la hoja de cada una. Cambiar la frecuencia y copiar las del mes anterior
          siguen en la pantalla de siempre, a un toque. */}
      <div className="mk-r" style={{ justifyContent: "center", flexWrap: "wrap" }}>
        {incomeTree ? <AgregarFuenteV2 incomeTree={incomeTree} /> : null}
        <Link className="mk-pl" href={hrefAdministrar}>
          Frecuencia y copiar del mes
        </Link>
      </div>
    </PantallaV2>
  );
}
