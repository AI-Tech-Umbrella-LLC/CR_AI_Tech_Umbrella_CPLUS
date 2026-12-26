"use client";

import "../../sistema-v2.css";
import { useEffect, useRef, type KeyboardEvent } from "react";

import { vibrar } from "@/lib/capacitor/haptica";

import { PopoverV2, usePopover } from "./popover-v2";

export type AccionDeMenu = { texto: string; alElegir: () => void; peligro?: boolean };

/** Adónde va el foco con cada tecla: flechas en círculo, Inicio y Fin a los extremos. */
export function siguienteIndice(actual: number, tecla: string, total: number): number {
  if (total === 0) return -1;
  if (tecla === "ArrowDown") return (actual + 1) % total;
  if (tecla === "ArrowUp") return (actual - 1 + total) % total;
  if (tecla === "Home") return 0;
  if (tecla === "End") return total - 1;
  return actual;
}

/**
 * Menú contextual del sistema 2.0: el «⋯» de una fila o de una tarjeta. Las acciones se recorren
 * con las flechas, Escape lo cierra y el foco vuelve al botón. Una acción que no se deshace va
 * marcada (`peligro`) y pide confirmación con `ConfirmarV2` antes de ejecutarse.
 */
export function MenuV2({ etiqueta, acciones }: { etiqueta: string; acciones: AccionDeMenu[] }) {
  const { abierto, setAbierto, ancla, disparador, id } = usePopover();
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    if (abierto) items.current[0]?.focus();
  }, [abierto]);
  const moverse = (e: KeyboardEvent<HTMLDivElement>) => {
    const actual = items.current.findIndex((b) => b === document.activeElement);
    const proximo = siguienteIndice(actual, e.key, acciones.length);
    if (proximo !== actual) {
      e.preventDefault();
      items.current[proximo]?.focus();
    }
  };
  return (
    <span className="mks-ancla" ref={ancla}>
      <button
        ref={disparador}
        type="button"
        className="mk-ib"
        aria-label={etiqueta}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        onClick={() => setAbierto(!abierto)}
      >
        <svg className="mk-ic" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="5" cy="12" r="1.2"></circle>
          <circle cx="12" cy="12" r="1.2"></circle>
          <circle cx="19" cy="12" r="1.2"></circle>
        </svg>
      </button>
      <PopoverV2 abierto={abierto} id={id} rol="menu" etiqueta={etiqueta}>
        <div className="mks-menu" onKeyDown={moverse}>
          {acciones.map((a, i) => (
            <button
              key={a.texto}
              ref={(b) => {
                items.current[i] = b;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              data-peligro={a.peligro ? "" : undefined}
              onClick={() => {
                setAbierto(false);
                disparador.current?.focus();
                vibrar("seleccion");
                a.alElegir();
              }}
            >
              {a.texto}
            </button>
          ))}
        </div>
      </PopoverV2>
    </span>
  );
}
