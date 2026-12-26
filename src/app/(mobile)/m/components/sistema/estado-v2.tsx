import "../../sistema-v2.css";
import type { ReactNode } from "react";

export type TipoDeEstado = "vacio" | "error" | "confirmacion";

const ICONO: Record<TipoDeEstado, string> = {
  vacio: "M4 7h16M4 12h10M4 17h7",
  error:
    "M12 8v5M12 16.5v.5M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  confirmacion: "M5 12l5 5 9-10",
};

/**
 * Estados de una sección del sistema 2.0: vacío (todavía no hay datos), error (algo no cargó) y
 * confirmación (algo quedó hecho). Siguen la regla de escritura: qué pasó, por qué importa y qué
 * hacer, con una sola acción. El error se anuncia de inmediato (`role="alert"`); los otros, con
 * cortesía (`role="status"`).
 */
export function EstadoV2({
  tipo,
  titulo,
  children,
  accion,
}: {
  tipo: TipoDeEstado;
  titulo: string;
  children?: ReactNode;
  /** Una sola acción: un enlace o un botón. */
  accion?: { texto: string; href?: string; alTocar?: () => void };
}) {
  return (
    <div className="mks-estado" data-tipo={tipo} role={tipo === "error" ? "alert" : "status"}>
      <span className="mks-icono" aria-hidden="true">
        <svg className="mk-ic" viewBox="0 0 24 24">
          <path d={ICONO[tipo]} />
        </svg>
      </span>
      <h3>{titulo}</h3>
      {children ? <p>{children}</p> : null}
      {accion?.href ? (
        <a className="mk-btn" href={accion.href}>
          {accion.texto}
        </a>
      ) : accion ? (
        <button type="button" className="mk-btn" onClick={accion.alTocar}>
          {accion.texto}
        </button>
      ) : null}
    </div>
  );
}
