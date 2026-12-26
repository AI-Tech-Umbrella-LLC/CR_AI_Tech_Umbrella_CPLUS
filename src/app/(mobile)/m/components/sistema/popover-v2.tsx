"use client";

import "../../sistema-v2.css";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * Popover del sistema 2.0: la base del globo de ayuda en escritorio y del menú contextual.
 * No es modal: se abre junto a su disparador, se cierra con Escape, tocando afuera o al volver
 * a tocar el disparador, y devuelve el foco al disparador al cerrarse. Material: vidrio.
 */
export function usePopover() {
  const [abierto, setAbierto] = useState(false);
  const ancla = useRef<HTMLSpanElement>(null);
  const disparador = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      if (ancla.current && !ancla.current.contains(e.target as Node)) setAbierto(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAbierto(false);
        disparador.current?.focus();
      }
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", escape);
    };
  }, [abierto]);
  return { abierto, setAbierto, ancla, disparador, id };
}

export function PopoverV2({
  abierto,
  id,
  lado = "fin",
  rol = "dialog",
  etiqueta,
  children,
}: {
  abierto: boolean;
  id: string;
  lado?: "inicio" | "fin";
  rol?: "dialog" | "menu" | "tooltip";
  etiqueta?: string;
  children: ReactNode;
}) {
  if (!abierto) return null;
  return (
    <div id={id} className="mks-popover" data-lado={lado} role={rol} aria-label={etiqueta}>
      {children}
    </div>
  );
}
