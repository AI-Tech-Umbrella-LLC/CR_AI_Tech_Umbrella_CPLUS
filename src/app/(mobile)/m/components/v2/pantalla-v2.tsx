import type { ReactNode } from "react";

import "../../mockup-v2.css";
import "../../mockup-v2-vivo.css";
import "../../tokens-semanticos-v2.css";
import "../../direccion-c-v2.css";
import "../../estados-v2.css";
import "../../movimiento-v2.css";

import { VistasNavV2 } from "./vistas-nav-v2";

export type VistaV2 = {
  href: string;
  etiqueta: string;
  activa?: boolean;
  /** Necesita Crecimiento en el plan: lleva candado para quien no lo tiene. */
  requiereCrecimiento?: true;
};

/**
 * El marco de toda pantalla de `/m` v2, con el marcado EXACTO de los mockups aprobados
 * (`docs/cartera-plus-redesign/mockups/*.dc.html`): `ph` > `sc` > cabecera `hd` (ojo `ey` + título
 * `h1` + lo que vaya a la derecha) + las vistas del núcleo `seg` + el contenido + el degradado `fd`.
 *
 * Las clases son las del mockup con el prefijo `mk-` (ver `scripts/design/portar-mockup.mjs`).
 * La barra inferior y el botón de registrar no van acá: los monta el layout de `/m`.
 */
export function PantallaV2({
  ojo,
  titulo,
  derecha,
  vistas,
  etiquetaVistas,
  separacion,
  cabecera,
  children,
}: {
  /** El renglón chico de arriba: «Jue 18 dic», «Día 18 de 31». */
  ojo: string;
  /** El núcleo: «Hoy», «Flujo», «Planes», «Patrimonio». */
  titulo: string;
  /** Lo que va a la derecha de la cabecera: botones redondos o el selector de mes. */
  derecha?: ReactNode;
  vistas?: VistaV2[];
  /** «Vistas de Hoy», para lectores de pantalla. */
  etiquetaVistas?: string;
  /** La separación entre bloques cuando el mockup de la pantalla no usa la de la hoja (14 px). */
  separacion?: number;
  /** Lo que va a la izquierda de la cabecera en vez del ojo y el título solos (la marca del Asesor). */
  cabecera?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mk-ph mk-app" data-pantalla-v2>
      <main className="mk-sc" style={separacion ? { gap: separacion } : undefined}>
        <div className="mk-hd" style={cabecera ? { alignItems: "center" } : undefined}>
          {cabecera ?? (
            <div>
              <div className="mk-ey">{ojo}</div>
              <h1 className="mk-h1">{titulo}</h1>
            </div>
          )}
          {derecha}
        </div>
        {vistas && vistas.length > 0 ? (
          <VistasNavV2 vistas={vistas} etiqueta={etiquetaVistas} />
        ) : null}
        {children}
      </main>
      <div className="mk-fd" />
    </div>
  );
}

/**
 * La cifra grande de una pantalla (`big` del mockup). Es `CifraQueRuedaV2`: cuando cambia con la
 * pantalla abierta, rueda de la anterior a la nueva, como en el mockup.
 */
export { CifraQueRuedaV2 as CifraGrandeV2, partesDeImporte } from "./cifra-que-rueda-v2";

/** Un ícono de trazo del mockup: `viewBox` 24, sin relleno. `chico` es la variante `.ic.s`. */
export function IconoV2({
  d,
  chico,
  className,
  etiqueta,
  children,
}: {
  /** El `d` de un solo trazo; para íconos con más formas, pasar `children`. */
  d?: string;
  chico?: boolean;
  className?: string;
  /** Si el ícono dice algo por sí solo; si no, se oculta a los lectores de pantalla. */
  etiqueta?: string;
  children?: ReactNode;
}) {
  return (
    <svg
      className={["mk-ic", chico ? "mk-s" : "", className ?? ""].filter(Boolean).join(" ")}
      viewBox="0 0 24 24"
      {...(etiqueta ? { role: "img", "aria-label": etiqueta } : { "aria-hidden": true })}
    >
      {d ? <path d={d} /> : null}
      {children}
    </svg>
  );
}
