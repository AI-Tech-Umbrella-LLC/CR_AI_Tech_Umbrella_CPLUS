"use client";

import "../../sistema-v2.css";
import { useEffect, useState, type ReactNode } from "react";

import { HojaV2 } from "../v2/hoja-v2";
import { PopoverV2, usePopover } from "./popover-v2";

/** Desde qué ancho el «?» abre un globo y no una hoja (el mismo corte que el escritorio v2). */
const ESCRITORIO = "(min-width: 900px)";

function useEsEscritorio(): boolean {
  const [es, setEs] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(ESCRITORIO);
    const cambio = () => setEs(mq.matches);
    cambio();
    mq.addEventListener("change", cambio);
    return () => mq.removeEventListener("change", cambio);
  }, []);
  return es;
}

/**
 * La ayuda del «?» (regla del proyecto: tooltips, no texto inline), refinada para el sistema 2.0.
 * En el teléfono abre la hoja del mockup, igual que `AyudaV2`; en escritorio, un globo junto al
 * ícono, que se cierra con Escape o tocando afuera. Convive con `AyudaV2`: las pantallas la
 * adoptan al portarse a la dirección C.
 */
export function AyudaContextualV2({ titulo, children }: { titulo: string; children: ReactNode }) {
  const escritorio = useEsEscritorio();
  const { abierto, setAbierto, ancla, disparador, id } = usePopover();
  return (
    <span className="mks-ancla" ref={ancla}>
      <button
        ref={disparador}
        type="button"
        className="mkv-ayuda"
        aria-label={titulo}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-controls={abierto && escritorio ? id : undefined}
        onClick={() => setAbierto(!abierto)}
      >
        <svg className="mk-ic mk-s" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9.3a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17v.4" />
        </svg>
      </button>
      {escritorio ? (
        <PopoverV2 abierto={abierto} id={id} lado="inicio" etiqueta={titulo}>
          <b className="mks-ayuda-titulo">{titulo}</b>
          <p className="mk-note">{children}</p>
        </PopoverV2>
      ) : (
        <HojaV2 abierta={abierto} titulo={titulo} alCerrar={() => setAbierto(false)}>
          <p className="mk-note">{children}</p>
        </HojaV2>
      )}
    </span>
  );
}
