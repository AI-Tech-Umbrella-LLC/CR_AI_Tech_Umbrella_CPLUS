import Link from "next/link";

import type { PatrimonioIndicadoresDatos } from "../../lib/patrimonio-indicadores-datos";
import { IconoV2, PantallaV2 } from "./pantalla-v2";
import { SerieDelDolarV2 } from "./serie-del-dolar-v2";
import { vistasDe } from "./vistas-v2";

/**
 * Hoy · Indicadores de `/m` v2: el mockup `Patrimonio-Indicadores.dc.html`, con su marcado y sus
 * clases. El mockup la dibuja en Patrimonio; pasó a Hoy porque queda abierta para todos los planes. De servidor; lo único de cliente es el cambio de rango de la serie.
 */
export function PatrimonioIndicadoresV2({
  datos,
  inicial,
  hrefAdministrar,
}: {
  datos: PatrimonioIndicadoresDatos;
  /** La inicial de la persona, para el botón de cuenta. */
  inicial: string;
  /** Donde están todos los indicadores, con los de Estados Unidos y su historia. */
  hrefAdministrar: string;
}) {
  const { vm } = datos;
  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Hoy"
      etiquetaVistas="Vistas de Hoy"
      vistas={vistasDe("hoy", "indicadores")}
      derecha={
        <Link className="mk-ib mk-av" href="/m/perfil" aria-label="Cuenta y configuración">
          {inicial}
        </Link>
      }
    >
      <div className="mk-hero" data-patrimonio-indicadores-v2>
        <div className="mk-lb">Dólar · tipo de cambio de venta</div>
        <div className="mk-big">
          {vm.venta ? (
            <>
              <span className="mk-tm" style={{ fontSize: 26, marginRight: 2 }}>
                ₡
              </span>
              {vm.venta}
            </>
          ) : (
            "—"
          )}
        </div>
        <div className="mk-vd mk-neu">{vm.variacion}</div>
      </div>

      <SerieDelDolarV2 rangos={vm.rangos} />

      <div className="mk-g2" data-indicadores>
        {vm.fichas.map((f) => (
          <div className="mk-k" key={f.etiqueta}>
            <span className="mk-l">{f.etiqueta}</span>
            <span className="mk-v">{f.valor}</span>
            <span className="mk-d mk-tm">{f.nota}</span>
          </div>
        ))}
      </div>

      <Link
        className="mk-card"
        href="/m/deudas"
        style={{ flexDirection: "row", alignItems: "center", padding: "12px 14px" }}
        data-para-vos
      >
        <span className="mk-bub mk-info">
          <IconoV2>
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
          </IconoV2>
        </span>
        <span className="mk-col mk-gr1" style={{ gap: 2 }}>
          <b style={{ fontSize: 14.5 }}>Qué significa para vos</b>
          <span className="mk-note">{vm.paraVos}</span>
        </span>
        <IconoV2 className="mk-tm" d="M9 6l6 6-6 6" />
      </Link>

      {/* Lo que el mockup no dibuja y la app ya tenía: el resto de los indicadores (la tasa
          interbancaria y los de Estados Unidos) con su historia. Queda a un toque, como píldora
          del mismo mockup. */}
      <div className="mk-r" style={{ justifyContent: "center" }}>
        <Link className="mk-pl" href={hrefAdministrar}>
          Todos los indicadores
        </Link>
      </div>
    </PantallaV2>
  );
}
