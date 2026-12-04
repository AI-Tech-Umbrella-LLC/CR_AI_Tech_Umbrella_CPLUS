import Link from "next/link";

import type { PatrimonioLibertadDatos } from "../../lib/patrimonio-libertad-datos";
import { ElCaminoV2 } from "./el-camino-v2";
import { PantallaV2 } from "./pantalla-v2";
import { vistasDe } from "./vistas-v2";

/**
 * Patrimonio · Libertad de `/m` v2: el mockup `Patrimonio-Libertad.dc.html`, con su marcado y sus
 * clases. De servidor; lo de cliente es elegir el aporte, que mueve el año y el camino.
 */
export function PatrimonioLibertadV2({
  datos,
  inicial,
  hrefAdministrar,
}: {
  datos: PatrimonioLibertadDatos;
  /** La inicial de la persona, para el botón de cuenta. */
  inicial: string;
  /** Donde están los tres hitos y se define el estilo de vida que fija el objetivo. */
  hrefAdministrar: string;
}) {
  const { vm } = datos;
  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Patrimonio"
      etiquetaVistas="Vistas de Patrimonio"
      vistas={vistasDe("patrimonio", "libertad")}
      derecha={
        <Link className="mk-ib mk-av" href="/m/perfil" aria-label="Cuenta y configuración">
          {inicial}
        </Link>
      }
    >
      <ElCaminoV2 vm={vm} />

      {vm.vacio ? (
        <div className="mk-card" data-sin-objetivo>
          <b>{vm.vacio.titulo}</b>
          <span className="mk-note">{vm.vacio.nota}</span>
        </div>
      ) : null}

      {/* Lo que el mockup no dibuja y la app ya hacía: los tres hitos (seguridad, independencia y
          libertad) y definir el estilo de vida que fija el objetivo. Queda a un toque, como
          píldora del mismo mockup. */}
      <div className="mk-r" style={{ justifyContent: "center" }}>
        <Link className="mk-pl" href={hrefAdministrar}>
          Hitos y estilo de vida
        </Link>
      </div>
    </PantallaV2>
  );
}
