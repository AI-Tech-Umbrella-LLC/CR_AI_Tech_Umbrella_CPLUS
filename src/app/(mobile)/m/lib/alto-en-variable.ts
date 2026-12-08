"use client";

import { useEffect, useRef } from "react";

/**
 * Publica el alto de un elemento en una variable CSS del documento mientras está montado, y la
 * retira al desmontarse. Para lo que flota fijo sobre la pantalla y mide lo que su texto pida (el
 * aviso del ritmo del mes): la pantalla necesita saber cuánto lugar dejarle, y eso en CSS solo no
 * se puede saber.
 */
export function useAltoEnVariable<T extends HTMLElement>(variable: `--${string}`, activo: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!activo || !el) return;
    const raiz = document.documentElement;
    const medir = () =>
      raiz.style.setProperty(variable, `${Math.ceil(el.getBoundingClientRect().height)}px`);
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => {
      observador.disconnect();
      raiz.style.removeProperty(variable);
    };
  }, [variable, activo]);
  return ref;
}
