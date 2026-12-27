import { Suspense } from "react";
import Link from "next/link";

import { constanciaEnabled } from "@/lib/flags";
import { formatMoney } from "@/lib/format";
import type { LibreParaGastar } from "@/modules/financial-base";

import { hoyPanelV2 } from "../../lib/hoy-panel-v2";
import type { PagosDeLaPantalla } from "../../lib/pagos-por-revisar-datos";
import { LIENZO_RITMO } from "../../lib/hoy-movil";
import { BotonBuscarV2 } from "../buscar-v2";
import { ConstanciaDeHoy } from "./constancia-de-hoy";
import { OjoDeMontos } from "./ojo-de-montos";
import { PagosV2 } from "./pagos-v2";
import { CifraGrandeV2, IconoV2, PantallaV2 } from "./pantalla-v2";
import { RitmoExplorableV2 } from "./ritmo-explorable-v2";
import { vistasDe } from "./vistas-v2";

const CLASE_DE_TONO = {
  pos: "mk-pos",
  neg: "mk-neg",
  aviso: "mk-warn",
  neutro: "mk-info",
} as const;

/**
 * Hoy · Panel de `/m` v2: el mockup `Main.dc.html`, con el mismo marcado y las mismas clases,
 * alimentado por «libre para gastar». Componente de servidor; lo único de cliente es el botón de
 * ocultar montos.
 */
export function HoyPanelV2({
  libre,
  hoyISO,
  inicial,
  accion,
  porRevisar,
}: {
  libre: LibreParaGastar;
  /** El día de hoy del usuario, `YYYY-MM-DD`. */
  hoyISO: string;
  /** La inicial de la persona, para el botón de cuenta. */
  inicial: string;
  /** La próxima mejor acción, si el plan propone una. */
  accion: { titulo: string } | null;
  /** Los pagos que llegaron solos y esperan el sobre o el monto. */
  porRevisar: PagosDeLaPantalla;
}) {
  const fmt = (n: number) => formatMoney(n, libre.moneda);
  const vm = hoyPanelV2(libre, fmt, hoyISO);
  const { ancho, alto } = LIENZO_RITMO;

  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Hoy"
      etiquetaVistas="Vistas de Hoy"
      vistas={vistasDe("hoy", "panel")}
      derecha={
        <div className="mk-r">
          {constanciaEnabled() ? (
            <Suspense fallback={null}>
              <ConstanciaDeHoy />
            </Suspense>
          ) : null}
          <BotonBuscarV2 />
          <OjoDeMontos />
          <Link className="mk-ib mk-av" href="/m/perfil" aria-label="Cuenta y configuración">
            {inicial}
          </Link>
        </div>
      }
    >
      <div className="mk-hero" data-hoy-panel-v2>
        <div className="mk-lb">
          {vm.etiqueta}{" "}
          <IconoV2
            chico
            etiqueta="Lo que entra este mes, menos lo que ya gastaste y lo que falta pagar"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M9.5 9.3a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17v.4" />
          </IconoV2>
        </div>
        <CifraGrandeV2 texto={fmt(vm.monto)} />
        <div className={`mk-vd ${CLASE_DE_TONO[vm.tono]}`}>
          <IconoV2 chico d={vm.tono === "pos" ? "M5 12l5 5 9-10" : "M12 8v5M12 16.5v.5"}>
            {vm.tono === "pos" ? null : <circle cx="12" cy="12" r="9" />}
          </IconoV2>
          {vm.frase}
        </div>
        {vm.pie ? <p className="mk-sub">{vm.pie}</p> : null}
      </div>

      {/* Pegado a la cifra, porque es lo que todavía no cuenta en ella. Va en el mismo lugar que en
          `HoyArranqueV2`: al guardar el primer gasto de una cuenta vacía la pantalla pasa de una a
          otra, y así React conserva el componente y el aviso «Listo, quedó en…» se alcanza a leer. */}
      <PagosV2 {...porRevisar} lugar="hoy" hoyISO={hoyISO} />

      {vm.ritmo ? (
        <div className="mk-card">
          <div className="mk-r mk-sp">
            <h2 className="mk-h2">Ritmo del mes</h2>
            <div className="mk-r" style={{ gap: 12 }} aria-hidden="true">
              <span className="mk-r mk-note" style={{ gap: 5 }}>
                <i className="mk-dt" style={{ background: "var(--accent)" }} />
                Real
              </span>
              <span className="mk-r mk-note" style={{ gap: 5 }}>
                <i className="mk-dt" style={{ background: "var(--dim)" }} />
                Ideal
              </span>
            </div>
          </div>
          <RitmoExplorableV2 dias={vm.ritmo.exploracion}>
            <svg viewBox={`0 0 ${ancho} ${alto}`} role="img" aria-label={vm.ritmo.descripcion}>
              <path className="mk-gr" d={`M0 20H${ancho}M0 65H${ancho}M0 110H${ancho}`} />
              <path className="mk-ld" d={vm.ritmo.ideal} />
              {vm.ritmo.proyeccion ? <path className="mk-lp" d={vm.ritmo.proyeccion} /> : null}
            </svg>
            <div className="mk-rv">
              <svg viewBox={`0 0 ${ancho} ${alto}`} aria-hidden="true">
                <path className="mk-ar" d={vm.ritmo.area} />
                <path className="mk-ln" d={vm.ritmo.real} />
                <circle className="mk-dot" cx={vm.ritmo.hoy.x} cy={vm.ritmo.hoy.y} r="5" />
              </svg>
            </div>
          </RitmoExplorableV2>
          <div className="mk-r mk-sp mk-mono" aria-hidden="true">
            {vm.ritmo.eje.map((d) => (
              <span key={d.texto} className={d.hoy ? "mk-tp" : undefined}>
                {d.texto}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mk-g3">
        {vm.cifras.map((c) => (
          <div key={c.etiqueta} className="mk-k">
            <span className="mk-l">{c.etiqueta}</span>
            <span className="mk-v">{c.valor}</span>
            <span className="mk-d mk-tm">{c.detalle}</span>
          </div>
        ))}
      </div>

      {accion ? (
        <Link
          className="mk-card"
          href="/m/mis-acciones"
          style={{ flexDirection: "row", alignItems: "center", padding: "12px 14px" }}
        >
          <span className="mk-bub mk-warn">
            <IconoV2 d="M13 2L4 14h7l-1 8 9-12h-7z" />
          </span>
          <span className="mk-col mk-gr1" style={{ gap: 2 }}>
            <span className="mk-ey">Tu próxima mejor acción</span>
            <b style={{ fontSize: 14.5 }}>{accion.titulo}</b>
          </span>
          <IconoV2 className="mk-tm" d="M9 6l6 6-6 6" />
        </Link>
      ) : null}
    </PantallaV2>
  );
}
