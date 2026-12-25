"use client";

import { useEffect, useState } from "react";

import { corrimientoVisible, oirTeclado, tapaElTeclado } from "./teclado";

/**
 * Alto (px) de lo VISIBLE — lo que queda por encima del teclado.
 *
 * Va de la mano del scroll-lock endurecido: una vez que el documento NO se desplaza al
 * abrir el teclado, la hoja `position: fixed; inset: 0` seguiría anclada al fondo de la ventana,
 * que queda DEBAJO del teclado — y el campo, tapado. Ajustando el alto de la hoja a lo visible,
 * el contenido queda por encima del teclado sin mover el documento.
 *
 * El dato sale de `lib/teclado.ts`: en la app de iOS `visualViewport` no se entera del teclado.
 *
 * Devuelve `null` si no hay hoja abierta (`active=false`) o no hay teclado: en ese caso la hoja usa
 * su altura de siempre (CSS), sin cambio de comportamiento.
 */
export function useVisualViewportHeight(active: boolean): number | null {
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    if (!active) return;
    const medir = () => {
      const tapa = tapaElTeclado();
      setHeight(tapa > 0 ? window.innerHeight - tapa - corrimientoVisible() : null);
    };
    medir();
    const dejarDeOir = oirTeclado(medir);
    return () => {
      dejarDeOir();
      setHeight(null);
    };
  }, [active]);

  return active ? height : null;
}
