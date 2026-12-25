"use client";

import { useEffect } from "react";

import { altoTeclado } from "./teclado-auth";

/** Los `input` que no abren el teclado: no hay nada que destapar. */
const SIN_TECLADO = new Set([
  "button",
  "checkbox",
  "color",
  "date",
  "datetime-local",
  "file",
  "month",
  "radio",
  "range",
  "reset",
  "submit",
  "time",
  "week",
]);

function abreTeclado(el: EventTarget | null): el is HTMLElement {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  return (
    el instanceof HTMLInputElement && !el.readOnly && !el.disabled && !SIN_TECLADO.has(el.type)
  );
}

/**
 * Cuánto hay que desplazar para que un campo quede a la vista entre `arriba` y `abajo`. Si ya se
 * ve entero, nada. `pegado` lo lleva arriba de todo aunque se vea: es para lo que abre una lista
 * debajo (el buscador de sobres), que necesita el lugar entre el campo y el teclado.
 */
export function cuantoDesplazar(
  campo: { top: number; bottom: number },
  zona: { arriba: number; abajo: number },
  pegado: boolean,
): number {
  if (pegado) return Math.round(campo.top - zona.arriba);
  if (campo.top >= zona.arriba && campo.bottom <= zona.abajo) return 0;
  const alto = campo.bottom - campo.top;
  // Al centro de lo visible; si no cabe, que se vea desde arriba.
  const margen = Math.max(0, (zona.abajo - zona.arriba - alto) / 2);
  return Math.round(campo.top - zona.arriba - margen);
}

/** Lo que se desplaza alrededor del campo: una hoja con su propio desplazamiento, o la página. */
function desplazable(el: HTMLElement): HTMLElement | "pagina" | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const css = getComputedStyle(p);
    if (/(auto|scroll)/.test(css.overflowY) && p.scrollHeight > p.clientHeight) return p;
    // Clavado a la ventana (el compositor del Asesor): su lugar lo decide el CSS.
    if (css.position === "fixed") return null;
  }
  return "pagina";
}

/**
 * Que el teclado del teléfono no tape lo que se está escribiendo, en TODA pantalla con sesión.
 *
 * El shell usa `KeyboardResize.None` a propósito (ver `mobile-shell/capacitor.config.ts`): el
 * teclado se superpone y la ventana no se achica. Las hojas del formulario ya lo resolvían
 * (`useVisualViewportHeight`) y las pantallas de entrada también (`TecladoAuth`); las pantallas y
 * las hojas del mockup, no: el campo quedaba debajo del teclado.
 *
 * Publica en `<html>`: `--m-teclado` (cuánto tapa), `--m-vv-top` (cuánto corrió iOS la ventana
 * visible) y `data-m-teclado` mientras está abierto. El CSS sube con eso las hojas y el compositor
 * y le da a la página lugar para desplazarse. Y al enfocar un campo, lo trae a la vista. No pinta
 * nada; sin `visualViewport` no hace nada.
 */
export function TecladoApp() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const raiz = document.documentElement;
    const tactil = window.matchMedia("(pointer: coarse)");

    const medir = () => {
      // Con la página ampliada la ventana visible también se achica, y eso no es un teclado.
      const ampliada = vv.scale > 1.01;
      const px =
        ampliada || !abreTeclado(document.activeElement)
          ? 0
          : altoTeclado(window.innerHeight, vv.height, vv.offsetTop);
      raiz.style.setProperty("--m-teclado", `${px}px`);
      raiz.style.setProperty("--m-vv-top", `${ampliada ? 0 : Math.round(vv.offsetTop)}px`);
      raiz.toggleAttribute("data-m-teclado", px > 0);
    };

    const destapar = () => {
      const campo = document.activeElement;
      if (!abreTeclado(campo) || !tactil.matches) return;
      const caja = desplazable(campo);
      if (!caja) return;
      const pegado = campo.closest<HTMLElement>("[data-teclado-arriba]");
      const r = (pegado ?? campo).getBoundingClientRect();
      const barra = document.querySelector(".m-shell .m-topbar")?.getBoundingClientRect().bottom;
      const techo =
        caja === "pagina"
          ? Math.max(barra ?? 0, areaSegura()) + vv.offsetTop
          : Math.max(caja.getBoundingClientRect().top, vv.offsetTop);
      const y = cuantoDesplazar(
        r,
        { arriba: techo + 12, abajo: vv.offsetTop + vv.height - 12 },
        Boolean(pegado),
      );
      if (y !== 0) (caja === "pagina" ? window : caja).scrollBy({ top: y, behavior: "smooth" });
    };

    let espera: ReturnType<typeof setTimeout> | undefined;
    // El teclado de iOS anima ~250 ms; antes de eso la ventana visible todavía no cambió.
    const alEnfocar = (e: FocusEvent) => {
      if (!abreTeclado(e.target)) return;
      clearTimeout(espera);
      espera = setTimeout(() => {
        medir();
        // Un cuadro después: el lugar para desplazarse aparece con `data-m-teclado`.
        requestAnimationFrame(destapar);
      }, 300);
    };

    medir();
    vv.addEventListener("resize", medir);
    vv.addEventListener("scroll", medir);
    document.addEventListener("focusin", alEnfocar);
    document.addEventListener("focusout", medir);
    return () => {
      clearTimeout(espera);
      vv.removeEventListener("resize", medir);
      vv.removeEventListener("scroll", medir);
      document.removeEventListener("focusin", alEnfocar);
      document.removeEventListener("focusout", medir);
      raiz.style.removeProperty("--m-teclado");
      raiz.style.removeProperty("--m-vv-top");
      raiz.removeAttribute("data-m-teclado");
    };
  }, []);

  return null;
}

/** El alto de la barra de estado (hora, señal, batería), medido del CSS. */
function areaSegura(): number {
  const sonda = document.createElement("div");
  sonda.style.cssText =
    "position:fixed;top:0;visibility:hidden;height:env(safe-area-inset-top,0px);pointer-events:none";
  document.body.appendChild(sonda);
  const alto = sonda.offsetHeight;
  sonda.remove();
  return alto;
}
