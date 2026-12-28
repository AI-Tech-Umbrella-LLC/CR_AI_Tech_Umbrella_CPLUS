"use client";

import { useEffect } from "react";

import { escucharNativo } from "@/lib/capacitor/escuchar";
import { capacitorAccesibilidad, capacitorStatusBar } from "@/lib/capacitor/native";

import { ATRIBUTO } from "../lib/cuenta-v2";

/** El estilo de la barra de estado para el tema que pinta la app: texto claro sobre oscuro. */
export function estiloDeBarra(tema: string | null): "DARK" | "LIGHT" {
  return tema === "dark" ? "DARK" : "LIGHT";
}

/**
 * Lo que la app nativa le cuenta a la web, y lo que la web le pide al teléfono (Experience 2.0,
 * M5 · PR 5). Fuera de la app, o en un binario viejo que no trae los plugins, no hace nada.
 *
 * - «Reducir transparencia» del iPhone: WebKit no soporta `prefers-reduced-transparency`, así que
 *   el puente nativo la lee y la deja en `<html>` (`data-sistema-sin-transparencia`). Las hojas de
 *   estilo la tratan igual que a la media query y que al ajuste de la app.
 * - La barra de estado sigue al tema de la app, no al del sistema: con la app en oscuro y el
 *   teléfono en claro, el reloj y la batería quedaban oscuros sobre fondo oscuro.
 */
export function SistemaDelTelefono() {
  useEffect(() => {
    const html = document.documentElement;
    let cerrado = false;
    let quitarOyente: (() => Promise<void>) | undefined;

    const accesibilidad = capacitorAccesibilidad();
    if (accesibilidad) {
      const aplicar = ({ reducirTransparencia }: { reducirTransparencia: boolean }) => {
        if (!cerrado) html.toggleAttribute(ATRIBUTO.sistemaSinTransparencia, reducirTransparencia);
      };
      Promise.resolve()
        .then(() => accesibilidad.estado())
        .then(aplicar)
        .catch(() => {});
      escucharNativo(() => accesibilidad.addListener("cambio", aplicar))
        .then((h) => {
          if (cerrado) void h.remove();
          else quitarOyente = h.remove;
        })
        .catch(() => {});
    }

    const barra = capacitorStatusBar();
    let observador: MutationObserver | undefined;
    if (barra) {
      const pintar = () => {
        Promise.resolve()
          .then(() => barra.setStyle({ style: estiloDeBarra(html.getAttribute("data-theme")) }))
          .catch(() => {});
      };
      pintar();
      observador = new MutationObserver(pintar);
      observador.observe(html, { attributes: true, attributeFilter: ["data-theme"] });
    }

    return () => {
      cerrado = true;
      observador?.disconnect();
      void quitarOyente?.();
    };
  }, []);

  return null;
}
