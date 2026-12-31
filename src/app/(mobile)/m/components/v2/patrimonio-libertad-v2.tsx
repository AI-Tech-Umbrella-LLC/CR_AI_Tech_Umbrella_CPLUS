import Link from "next/link";
import type { ReactNode } from "react";

import type { PatrimonioLibertadDatos } from "../../lib/patrimonio-libertad-datos";
import type { EstiloDeVida } from "../../lib/estilo-de-vida";
import { ElCaminoV2 } from "./el-camino-v2";
import { EscaleraV2 } from "./escalera-v2";
import { EstiloDeVidaV2 } from "./estilo-de-vida-v2";
import { PantallaV2 } from "./pantalla-v2";
import { vistasDe } from "./vistas-v2";

/**
 * Patrimonio · Libertad de `/m` v2: el mockup `Patrimonio-Libertad.dc.html`, con su marcado y sus
 * clases. De servidor; lo de cliente es elegir el aporte, que mueve el año y el camino.
 */
export function PatrimonioLibertadV2({
  datos,
  inicial,
  estilo,
  capsula,
}: {
  datos: PatrimonioLibertadDatos;
  /** La inicial de la persona, para el botón de cuenta. */
  inicial: string;
  /** El estilo de vida deseado, para definirlo o editarlo desde su hoja. */
  estilo?: EstiloDeVida;
  /** El chip «¿Por qué…?» de hoy, si toca (`capsulasEnabled`). */
  capsula?: ReactNode;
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

      {capsula}

      {/* La escalera (ola 1 del doc 24, aprobada por Memo el 31-dic): los tres hitos, de dónde
          sale el número de seguridad y el retorno. Ya no hace falta la pantalla anterior. */}
      {datos.escalera ? <EscaleraV2 datos={datos.escalera} /> : null}

      {/* Definir o editar el estilo de vida que fija el objetivo, en su hoja. */}
      {estilo ? (
        <div className="mk-r" style={{ justifyContent: "center", flexWrap: "wrap" }}>
          <EstiloDeVidaV2 estilo={estilo} />
        </div>
      ) : null}
    </PantallaV2>
  );
}
