import Link from "next/link";

import { arranqueDeHoyV2, ojoDeHoy } from "../../lib/hoy-panel-v2";
import type { PagosDeLaPantalla } from "../../lib/pagos-por-revisar-datos";
import { OjoDeMontos } from "./ojo-de-montos";
import { PagosV2 } from "./pagos-v2";
import { IconoV2, PantallaV2 } from "./pantalla-v2";
import { vistasDe } from "./vistas-v2";

type Progreso = Parameters<typeof arranqueDeHoyV2>[0];

/**
 * Hoy · Panel de `/m` v2 para una cuenta SIN datos: el mismo armazón del mockup `Main.dc.html`
 * (cabecera, vistas, barra inferior), con los cuatro asistentes de configuración en lugar de la
 * cifra y el ritmo, que todavía no tienen con qué calcularse. En cuanto hay ingreso, presupuesto
 * o un gasto, la página pasa sola a `HoyPanelV2`.
 */
export function HoyArranqueV2({
  progreso,
  hoyISO,
  inicial,
  porRevisar,
}: {
  progreso: Progreso;
  /** El día de hoy del usuario, `YYYY-MM-DD`. */
  hoyISO: string;
  /** La inicial de la persona, para el botón de cuenta. */
  inicial: string;
  /** Los pagos que llegaron solos: una cuenta sin datos del mes también los recibe. */
  porRevisar: PagosDeLaPantalla;
}) {
  const { pasos, siguiente, boton } = arranqueDeHoyV2(progreso);

  return (
    <PantallaV2
      ojo={ojoDeHoy(hoyISO)}
      titulo="Hoy"
      etiquetaVistas="Vistas de Hoy"
      vistas={vistasDe("hoy", "panel")}
      derecha={
        <div className="mk-r">
          <OjoDeMontos />
          <Link className="mk-ib mk-av" href="/m/perfil" aria-label="Cuenta y configuración">
            {inicial}
          </Link>
        </div>
      }
    >
      <div className="mk-hero" data-hoy-arranque-v2>
        <div className="mk-lb">Libre para gastar</div>
        <h2 className="mk-h2">Contanos cuánto entra y a dónde va</h2>
        <p className="mk-sub">
          Con tus ingresos y tu presupuesto, acá vas a ver cuánto te queda para gastar hoy y cómo va
          tu mes.
        </p>
        {siguiente && boton ? (
          <Link className="mk-btn" href={siguiente.href} style={{ marginTop: 12 }}>
            {boton}
          </Link>
        ) : null}
      </div>

      {/* Mismo lugar que en `HoyPanelV2` (ahí está el porqué). */}
      <PagosV2 {...porRevisar} lugar="hoy" hoyISO={hoyISO} />

      {pasos.length > 0 ? (
        <div className="mk-card">
          <h2 className="mk-h2">Configurá tu cuenta</h2>
          <div className="mk-rows">
            {pasos.map((p) => (
              <Link className="mk-row" key={p.id} href={p.href}>
                <span className="mk-t">
                  <b>{p.titulo}</b>
                  <span>{p.proposito}</span>
                </span>
                <span className={p.listo ? "mk-a mk-pos" : "mk-a"}>
                  <span>{p.estado}</span>
                </span>
                <IconoV2 className="mk-tm" d="M9 6l6 6-6 6" />
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </PantallaV2>
  );
}
