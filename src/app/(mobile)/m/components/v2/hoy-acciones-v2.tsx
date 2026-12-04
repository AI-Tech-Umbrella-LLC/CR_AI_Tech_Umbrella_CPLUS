import Link from "next/link";

import type { ActionPlan } from "@/modules/actions/types";

import { hoyAccionesV2, type IconoDeAccion, type TonoDeAccion } from "../../lib/hoy-acciones-v2";
import { AvisoPendienteV2 } from "./aviso-pendiente-v2";
import { IconoV2, PantallaV2 } from "./pantalla-v2";
import { vistasDe } from "./vistas-v2";

const CLASE_DE_TONO: Record<TonoDeAccion, string> = {
  warn: "mk-warn",
  info: "mk-info",
  pos: "mk-pos",
};

const CLASE_DE_CHIP = { pos: "mk-pos", neu: "mk-neu" } as const;

/** Los íconos de las tarjetas, con las formas exactas de los mockups (lienzo de 24). */
export function IconoDeAccionV2({ icono }: { icono: IconoDeAccion }) {
  switch (icono) {
    case "rayo":
      return <IconoV2 d="M13 2L4 14h7l-1 8 9-12h-7z" />;
    case "calendario":
      return (
        <IconoV2>
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M3 10h18M8 3v4M16 3v4" />
        </IconoV2>
      );
    case "escudo":
      return <IconoV2 d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />;
    default:
      return <IconoV2 d="M3 17l6-6 4 4 8-8M15 7h6v6" />;
  }
}

/**
 * Hoy · Acciones de `/m` v2: el mockup `Hoy-Acciones.dc.html`, con su marcado y sus clases. De
 * servidor: la lista no tiene estado, y cada píldora es un enlace al detalle de su acción.
 */
export function HoyAccionesV2({
  plan,
  fechasHechas,
  hoyISO,
  inicial,
}: {
  plan: Pick<ActionPlan, "hero" | "now">;
  /** El día en que se marcó hecha cada acción, en la zona de la persona (`YYYY-MM-DD`). */
  fechasHechas: string[];
  hoyISO: string;
  /** La inicial del nombre, para el botón de la cuenta. */
  inicial: string;
}) {
  const vm = hoyAccionesV2(plan, fechasHechas, hoyISO);

  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Hoy"
      etiquetaVistas="Vistas de Hoy"
      vistas={vistasDe("hoy", "acciones")}
      separacion={12}
      derecha={
        <Link className="mk-ib mk-av" href="/m/perfil" aria-label="Cuenta y configuración">
          {inicial}
        </Link>
      }
    >
      <div className="mk-r mk-sp" data-hoy-acciones-v2>
        <span className="mk-lb">Ordenadas por impacto</span>
        <span className="mk-chip mk-neu">{vm.pendientes}</span>
      </div>

      {vm.tarjetas.length === 0 ? (
        <div className="mk-card">
          <b>No hay nada pendiente</b>
          <span className="mk-sub">
            Cuando algo de tu mes pida una decisión, va a aparecer acá con su impacto.
          </span>
        </div>
      ) : null}

      {vm.tarjetas.map((t) => (
        <div className="mk-card" key={t.clave} data-accion={t.clave}>
          <div className="mk-r" style={{ gap: 12, alignItems: "flex-start" }}>
            <span className={`mk-bub ${CLASE_DE_TONO[t.tono]}`}>
              <IconoDeAccionV2 icono={t.icono} />
            </span>
            <div className="mk-col mk-gr1" style={{ gap: 3 }}>
              <b>{t.titulo}</b>
              <span className="mk-sub">{t.por}</span>
            </div>
          </div>
          <div className="mk-r mk-sp">
            <span className={`mk-chip ${CLASE_DE_CHIP[t.chip.tono]}`}>{t.chip.texto}</span>
            <Link className={t.principal ? "mk-pl mk-go" : "mk-pl"} href={t.href}>
              {t.verbo}
            </Link>
          </div>
        </div>
      ))}

      {vm.hechas ? (
        <Link
          className="mk-card"
          href="/m/mis-acciones?tab=progreso"
          style={{ flexDirection: "row", alignItems: "center", padding: "12px 16px" }}
        >
          <IconoV2 className="mk-tp" d="M5 12l5 5 9-10" />
          <span className="mk-gr1" style={{ fontWeight: 600 }}>
            {vm.hechas}
          </span>
          <IconoV2 className="mk-tm" d="M9 6l6 6-6 6" />
        </Link>
      ) : null}
      {/* Lo que se decidió en el detalle de una acción se avisa acá, al volver a la lista. */}
      <AvisoPendienteV2 />
    </PantallaV2>
  );
}
