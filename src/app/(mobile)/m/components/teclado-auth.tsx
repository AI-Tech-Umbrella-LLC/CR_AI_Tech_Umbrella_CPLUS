"use client";

import { useEffect } from "react";

/**
 * Cuánto tapa el teclado, en px, a partir del viewport visible. Con `resize: None` (ver
 * `mobile-shell/capacitor.config.ts`) el WebView no se achica: `innerHeight` sigue siendo la
 * pantalla entera y `visualViewport.height` es solo lo que queda por encima del teclado.
 */
export function altoTeclado(innerHeight: number, vvHeight: number, vvOffsetTop: number): number {
  const tapa = Math.round(innerHeight - vvHeight - vvOffsetTop);
  // Menos de 80 px no es un teclado (barras del navegador, redondeos): no se reserva nada.
  return tapa >= 80 ? tapa : 0;
}

/**
 * Pantallas de entrada (/m/login, /m/signup, /m/reset-password): que el teclado de iOS no
 * tape el campo enfocado.
 *
 * Por qué hace falta: el shell usa `KeyboardResize.None` a propósito (#509/#513), así que el
 * teclado solo se superpone. Las hojas lo resuelven con `useVisualViewportHeight`, pero estas
 * pantallas no son hojas: son una columna centrada en `100dvh`, y el campo de contraseña
 * quedaba debajo del teclado.
 *
 * Qué hace: publica el alto del teclado en `--m-teclado` (lo usa `.m-login` como relleno
 * inferior, así la columna se centra en el área visible y el documento puede desplazarse) y,
 * al enfocar un campo, lo trae al centro cuando el teclado terminó de abrir. No pinta nada.
 * Sin `visualViewport` (navegadores viejos) no hace nada y todo queda como antes.
 */
export function TecladoAuth() {
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!vv) return;
    const raiz = document.documentElement;

    const medir = () => {
      const px = altoTeclado(window.innerHeight, vv.height, vv.offsetTop);
      raiz.style.setProperty("--m-teclado", `${px}px`);
    };

    let espera: ReturnType<typeof setTimeout> | undefined;
    const alEnfocar = (e: FocusEvent) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
      clearTimeout(espera);
      // El teclado de iOS anima ~250 ms; antes de eso visualViewport todavía no cambió.
      espera = setTimeout(() => {
        medir();
        el.scrollIntoView({ block: "center", behavior: "smooth" });
      }, 300);
    };

    medir();
    vv.addEventListener("resize", medir);
    document.addEventListener("focusin", alEnfocar);
    return () => {
      clearTimeout(espera);
      vv.removeEventListener("resize", medir);
      document.removeEventListener("focusin", alEnfocar);
      raiz.style.removeProperty("--m-teclado");
    };
  }, []);

  return null;
}
