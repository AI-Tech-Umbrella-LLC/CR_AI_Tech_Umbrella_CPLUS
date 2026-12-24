import Link from "next/link";

import type { PatrimonioResumenDatos } from "../../lib/patrimonio-resumen-datos";
import { ClaseDeActivosV2 } from "./clase-de-activos-v2";
import { ComoHaCrecidoV2 } from "./como-ha-crecido-v2";
import { CifraGrandeV2, IconoV2, PantallaV2 } from "./pantalla-v2";
import { vistasDe } from "./vistas-v2";

const CLASE_DE_VEREDICTO = { pos: "mk-pos", neg: "mk-neg", neutro: "mk-info" } as const;
/** La flecha de tendencia del mockup, y la misma hacia abajo. */
const FLECHA = {
  sube: "M3 17l6-6 4 4 8-8M15 7h6v6",
  baja: "M3 7l6 6 4-4 8 8M15 17h6v-6",
} as const;

/**
 * Patrimonio · Resumen de `/m` v2: el mockup `Patrimonio-Resumen.dc.html`, con su marcado y sus
 * clases. De servidor; lo único de cliente es el cambio de rango de «Cómo ha crecido».
 */
export function PatrimonioResumenV2({
  datos,
  fmt,
  inicial,
  hrefAdministrar,
}: {
  datos: PatrimonioResumenDatos;
  fmt: (n: number) => string;
  /** La inicial de la persona, para el botón de cuenta. */
  inicial: string;
  /** Donde se anotan y se editan los activos y los pasivos. */
  hrefAdministrar: string;
}) {
  const { vm, editablesPorClase } = datos;
  const c = vm.composicion;
  return (
    <PantallaV2
      ojo="Lo que tenés menos lo que debés"
      titulo="Patrimonio"
      etiquetaVistas="Vistas de Patrimonio"
      vistas={vistasDe("patrimonio", "resumen")}
      derecha={
        <Link className="mk-ib mk-av" href="/m/perfil" aria-label="Cuenta y configuración">
          {inicial}
        </Link>
      }
    >
      <div className="mk-hero" data-patrimonio-resumen-v2>
        <div className="mk-lb">Patrimonio neto</div>
        <CifraGrandeV2 texto={fmt(vm.neto)} />
        <div className={`mk-vd ${CLASE_DE_VEREDICTO[vm.veredicto.tono]}`}>
          {vm.veredicto.flecha ? <IconoV2 chico d={FLECHA[vm.veredicto.flecha]} /> : null}
          {vm.veredicto.texto}
        </div>
      </div>

      <ComoHaCrecidoV2 rangos={vm.rangos} inicial={vm.rangoInicial} />

      {c ? (
        <div className="mk-card" style={{ gap: 10 }} data-de-que-esta-hecho>
          <div className="mk-r mk-sp">
            <h2 className="mk-h2">De qué está hecho</h2>
            <span className="mk-note">{c.activos}</span>
          </div>
          {c.tramos.length > 0 ? (
            <div className="mk-stk" role="img" aria-label={c.descripcion}>
              {c.tramos.map((t) => (
                <i key={t.etiqueta} style={{ width: `${t.ancho}%`, background: t.color }} />
              ))}
            </div>
          ) : null}
          <div className="mk-col">
            {c.tramos.map((t) => {
              const renglon = (
                <>
                  <span className="mk-r">
                    <i className="mk-dt" style={{ background: t.color }} />
                    {t.etiqueta}
                  </span>
                  <span className="mk-num">{t.monto}</span>
                </>
              );
              const editables = editablesPorClase?.[t.etiqueta];
              return t.href ? (
                <Link className="mk-r mk-sp" href={t.href} key={t.etiqueta}>
                  {renglon}
                </Link>
              ) : editables && editables.length > 0 ? (
                // Con activos anotados a mano, el renglón se toca y abre su hoja de valores.
                <ClaseDeActivosV2
                  key={t.etiqueta}
                  etiqueta={t.etiqueta}
                  monto={t.monto}
                  color={t.color}
                  activos={editables}
                />
              ) : (
                <div className="mk-r mk-sp" key={t.etiqueta}>
                  {renglon}
                </div>
              );
            })}
            {c.deudas ? (
              <Link
                className="mk-r mk-sp"
                href="/m/deudas"
                style={{ borderTop: "1px solid var(--line)", paddingTop: 8, marginTop: 2 }}
                data-deudas
              >
                <span className="mk-r">
                  <i className="mk-dt" style={{ background: "var(--c5)" }} />
                  Deudas
                </span>
                <span className="mk-num mk-tn">{c.deudas}</span>
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Lo que el mockup no dibuja y la app ya hacía: anotar o borrar un activo, y los pasivos.
          Queda a un toque, como píldora del mismo mockup (el valor de un activo anotado se
          actualiza tocando su clase en «De qué está hecho»). */}
      <div className="mk-r" style={{ justifyContent: "center" }}>
        <Link className="mk-pl" href={hrefAdministrar}>
          Administrar patrimonio
        </Link>
      </div>
    </PantallaV2>
  );
}
