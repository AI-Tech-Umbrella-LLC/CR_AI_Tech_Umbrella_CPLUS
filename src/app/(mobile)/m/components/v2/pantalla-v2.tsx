import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import "../../mockup-v2.css";
import "../../mockup-v2-vivo.css";

export type VistaV2 = { href: string; etiqueta: string; activa?: boolean };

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
  children: ReactNode;
}) {
  return (
    <div className="mk-ph mk-app" data-pantalla-v2>
      <div className="mk-sc" style={separacion ? { gap: separacion } : undefined}>
        <div className="mk-hd">
          <div>
            <div className="mk-ey">{ojo}</div>
            <h1 className="mk-h1">{titulo}</h1>
          </div>
          {derecha}
        </div>
        {vistas && vistas.length > 0 ? (
          <nav className="mk-seg" aria-label={etiquetaVistas}>
            {vistas.map((v) => (
              <Link
                key={v.href}
                href={v.href}
                className={v.activa ? "mk-on" : undefined}
                aria-current={v.activa ? "page" : undefined}
              >
                {v.etiqueta}
              </Link>
            ))}
          </nav>
        ) : null}
        {children}
      </div>
      <div className="mk-fd" />
    </div>
  );
}

/** Parte «₡505.000» en símbolo y cifra: el mockup pinta el símbolo más chico y en gris. */
export function partesDeImporte(texto: string): { simbolo: string; cifra: string } {
  const m = /^([^\d]*)(.*)$/.exec(texto);
  return { simbolo: (m?.[1] ?? "").trim(), cifra: m?.[2] ?? texto };
}

/**
 * La cifra grande de una pantalla (`big` del mockup): el símbolo más chico y en gris, y el número
 * en 46 px. `--mk-largo` le dice a la hoja cuántos caracteres tiene, para que un importe de nueve
 * cifras se achique hasta caber en un teléfono angosto en vez de cortarse (`mockup-v2-vivo.css`).
 * Con los importes del mockup no cambia nada: sigue en 46 px.
 */
export function CifraGrandeV2({ texto }: { texto: string }) {
  const { simbolo, cifra } = partesDeImporte(texto);
  return (
    <div className="mk-big" style={{ "--mk-largo": cifra.length + 1 } as CSSProperties}>
      <span className="mk-tm" style={{ fontSize: 26, marginRight: 2 }}>
        {simbolo}
      </span>
      {cifra}
    </div>
  );
}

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
