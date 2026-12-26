"use client";

import "../../sistema-v2.css";
import type { ReactNode } from "react";

import { HojaV2 } from "../v2/hoja-v2";

/**
 * Confirmación del sistema 2.0 para lo que no se deshace (borrar una meta, una póliza, una
 * cuenta). Es la hoja del mockup, que ya es un diálogo de verdad (foco, Escape, `inert`). Dice
 * la consecuencia en una frase y nombra la acción en el botón («Borrar la meta», no «Aceptar»).
 * El botón de peligro va en rojo y el de seguir como estaba queda a mano, debajo.
 */
export function ConfirmarV2({
  abierta,
  titulo,
  accion,
  peligro = false,
  confirmando = false,
  alConfirmar,
  alCancelar,
  children,
}: {
  abierta: boolean;
  titulo: string;
  /** El verbo y el objeto: «Borrar la meta». */
  accion: string;
  peligro?: boolean;
  confirmando?: boolean;
  alConfirmar: () => void;
  alCancelar: () => void;
  /** La consecuencia, en una frase. */
  children: ReactNode;
}) {
  return (
    <HojaV2 abierta={abierta} titulo={titulo} alCerrar={alCancelar}>
      <p className="mk-sub">{children}</p>
      <button
        type="button"
        className={peligro ? "mk-btn mks-peligro" : "mk-btn"}
        aria-busy={confirmando || undefined}
        disabled={confirmando}
        onClick={alConfirmar}
      >
        {accion}
      </button>
      <button type="button" className="mk-btn mk-sec" onClick={alCancelar} disabled={confirmando}>
        Cancelar
      </button>
    </HojaV2>
  );
}
