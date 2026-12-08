import type { FlujoRecurrentesDatos } from "../../lib/flujo-recurrentes-datos";
import { PAGOS_A_LA_VISTA } from "../../lib/flujo-recurrentes-v2";
import { CargoQueSeRepiteV2 } from "./cargo-que-se-repite-v2";
import { CifraGrandeV2, IconoV2, PantallaV2 } from "./pantalla-v2";
import { SelectorDeMesV2 } from "./selector-de-mes-v2";
import { VerLosPagosV2 } from "./ver-los-pagos-v2";
import { vistasDe } from "./vistas-v2";

const CLASE_DE_VEREDICTO = {
  pos: "mk-pos",
  info: "mk-info",
  aviso: "mk-warn",
  neutro: "mk-info",
} as const;

/** El punto de un pago que falta: hueco, con el borde azul del mockup. */
const HUECO = { background: "var(--surface)", boxShadow: "inset 0 0 0 2px var(--c2)" } as const;

/**
 * Flujo · Recurrentes de `/m` v2: el mockup `Flujo-Recurrentes.dc.html`, con su marcado y sus
 * clases. De servidor: la línea del mes son puntos con la posición y el tamaño que les dio
 * `flujoRecurrentesV2`.
 */
export function FlujoRecurrentesV2({
  datos,
  fmt,
}: {
  datos: FlujoRecurrentesDatos;
  fmt: (n: number) => string;
}) {
  const { vm, selector } = datos;
  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Flujo"
      etiquetaVistas="Vistas de Flujo"
      vistas={vistasDe("flujo", "recurrentes")}
      derecha={<SelectorDeMesV2 selector={selector} />}
    >
      <div className="mk-hero" data-flujo-recurrentes-v2>
        <div className="mk-lb">{vm.etiqueta}</div>
        <CifraGrandeV2 texto={fmt(vm.total)} />
        <div className={`mk-vd ${CLASE_DE_VEREDICTO[vm.veredicto.tono]}`}>
          {vm.veredicto.icono === "listo" ? (
            <IconoV2 chico d="M5 12l5 5 9-10" />
          ) : (
            <IconoV2 chico d="M3 10h18M8 3v4M16 3v4">
              <rect x="3" y="5" width="18" height="16" rx="3" />
            </IconoV2>
          )}
          {vm.veredicto.texto}
        </div>
      </div>

      {vm.vistazo ? (
        <div className="mk-card" data-el-mes-de-un-vistazo>
          <div className="mk-r mk-sp">
            <h2 className="mk-h2">El mes de un vistazo</h2>
            <div className="mk-r" style={{ gap: 12 }}>
              <span className="mk-r mk-note" style={{ gap: 5 }}>
                <i className="mk-dt" style={{ background: "var(--accent)" }} />
                Pagado
              </span>
              <span className="mk-r mk-note" style={{ gap: 5 }}>
                <i className="mk-dt" style={HUECO} />
                Falta
              </span>
            </div>
          </div>
          <div
            style={{ position: "relative", height: 30, margin: "0 12px" }}
            role="img"
            aria-label={vm.vistazo.descripcion}
          >
            <div
              style={{
                position: "absolute",
                left: -12,
                right: -12,
                top: 14,
                height: 2,
                borderRadius: 1,
                background: "var(--line)",
              }}
            />
            {vm.vistazo.hoy !== null ? (
              <div
                data-hoy
                style={{
                  position: "absolute",
                  left: `${vm.vistazo.hoy}%`,
                  top: 0,
                  bottom: 0,
                  width: 2,
                  marginLeft: -1,
                  background: "var(--text)",
                }}
              />
            ) : null}
            {vm.vistazo.puntos.map((p) => (
              <i
                className="mk-dt"
                key={p.id}
                style={{
                  position: "absolute",
                  top: 15,
                  left: `${p.izquierda}%`,
                  width: p.tamano,
                  height: p.tamano,
                  margin: -p.tamano / 2,
                  ...(p.pagado ? { background: "var(--accent)" } : HUECO),
                }}
              />
            ))}
          </div>
          <div className="mk-r mk-sp mk-mono">
            {vm.vistazo.eje.map((d) => (
              <span key={d.texto} style={d.hoy ? { color: "var(--text)" } : undefined}>
                {d.texto}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {vm.falta ? (
        <div className="mk-card" style={{ padding: "12px 16px 6px", gap: 2 }} data-lo-que-falta>
          <div className="mk-r mk-sp">
            <h2 className="mk-h2">{vm.falta.titulo}</h2>
            {vm.falta.filas.length > PAGOS_A_LA_VISTA ? (
              <VerLosPagosV2 titulo={vm.falta.titulo} filas={vm.falta.filas} />
            ) : null}
          </div>
          <div className="mk-rows">
            {vm.falta.filas.slice(0, PAGOS_A_LA_VISTA).map((f) => (
              <div className="mk-row" key={f.id}>
                <div className="mk-t">
                  <b>{f.nombre}</b>
                  <span>{f.cuando}</span>
                </div>
                <div className="mk-a">{f.monto}</div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {vm.vacio ? (
        <div className="mk-card" data-sin-recurrentes>
          <b>{vm.vacio.titulo}</b>
          <span className="mk-note">{vm.vacio.nota}</span>
        </div>
      ) : null}

      <CargoQueSeRepiteV2 cargo={datos.cargo} sumados={datos.sumados} />
    </PantallaV2>
  );
}
