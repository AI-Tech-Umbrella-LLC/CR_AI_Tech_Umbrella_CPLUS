"use client";

import { useEffect } from "react";

import { corrimientoVisible, oirTeclado, tapaElTeclado } from "../lib/teclado";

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
function desplazable(el: HTMLElement, aunqueQuepa = false): HTMLElement | "pagina" | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const css = getComputedStyle(p);
    if (/(auto|scroll)/.test(css.overflowY) && (aunqueQuepa || p.scrollHeight > p.clientHeight))
      return p;
    // Clavado a la ventana (el compositor del Asesor): su lugar lo decide el CSS.
    if (css.position === "fixed") return null;
  }
  return "pagina";
}

/**
 * Que el teclado del teléfono no tape lo que se está escribiendo, en TODO `/m`: lo monta el layout
 * raíz, así que vale también para el ingreso, el registro y el perfil inicial.
 *
 * El shell usa `KeyboardResize.None` a propósito (ver `mobile-shell/capacitor.config.ts`): el
 * teclado se superpone y la ventana no se achica. Este componente publica en `<html>`:
 * `--m-teclado` (cuánto tapa), `--m-vv-top` (cuánto se corrió la ventana visible) y
 * `data-m-teclado` mientras está abierto. El CSS sube con eso lo que va clavado abajo y le da a la
 * página lugar para desplazarse; y el campo enfocado se trae a la vista. No pinta nada.
 */
export function TecladoApp() {
  useEffect(() => {
    const raiz = document.documentElement;
    const tactil = window.matchMedia("(pointer: coarse)");
    const sinMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)");
    let tapa = 0;

    const destapar = () => {
      const campo = document.activeElement;
      if (!abreTeclado(campo) || !tactil.matches) return;
      const caja = desplazable(campo);
      if (!caja) return;
      const pegado = campo.closest<HTMLElement>("[data-teclado-arriba]");
      const r = (pegado ?? campo).getBoundingClientRect();
      const barra = document.querySelector(".m-shell .m-topbar")?.getBoundingClientRect().bottom;
      const corrida = corrimientoVisible();
      const techo =
        caja === "pagina"
          ? Math.max(barra ?? 0, areaSegura()) + corrida
          : Math.max(caja.getBoundingClientRect().top, corrida);
      const y = cuantoDesplazar(
        r,
        { arriba: techo + 12, abajo: window.innerHeight - tapa - 12 },
        Boolean(pegado),
      );
      if (y !== 0)
        (caja === "pagina" ? window : caja).scrollBy({
          top: y,
          behavior: sinMovimiento.matches ? "auto" : "smooth",
        });
    };

    let espera: ReturnType<typeof setTimeout> | undefined;
    const destaparEn = (ms: number) => {
      clearTimeout(espera);
      // Un cuadro después: el lugar para desplazarse aparece con `data-m-teclado`.
      espera = setTimeout(() => requestAnimationFrame(destapar), ms);
    };

    // Sin teclado no se toca el documento: el CSS ya cae en 0 px, y escribir en `<html>` al cargar
    // obliga a recalcular y repintar la página entera para nada.
    const publicar = (nombre: string, px: number) => {
      const valor = px === 0 ? "" : `${px}px`;
      if (raiz.style.getPropertyValue(nombre) !== valor) raiz.style.setProperty(nombre, valor);
    };

    const medir = () => {
      const antes = tapa;
      tapa = tapaElTeclado();
      publicar("--m-teclado", tapa);
      publicar("--m-vv-top", corrimientoVisible());
      if (raiz.hasAttribute("data-m-teclado") !== tapa > 0)
        raiz.toggleAttribute("data-m-teclado", tapa > 0);
      if (tapa > antes) destaparEn(50);
    };
    // Pasar de un campo a otro con el teclado ya abierto no cambia su alto: se destapa igual. Y
    // donde la ventana se achica sola (Android), cuando terminó de abrir.
    const alEnfocar = (e: FocusEvent) => {
      if (!abreTeclado(e.target)) return;
      vigilar(e.target);
      destaparEn(tapa > 0 ? 50 : 350);
    };
    const alSalir = () => crece.disconnect();

    // Lo que se termina de cargar después de abrir un formulario (el historial de una inversión, un
    // precio) empuja el campo hacia abajo, detrás del teclado: se lo vuelve a traer a la vista.
    const crece = new ResizeObserver(() => {
      if (tapa > 0) destaparEn(50);
    });
    const vigilar = (campo: HTMLElement) => {
      crece.disconnect();
      // La hoja que todavía no desborda es justo la que va a crecer.
      const caja = desplazable(campo, true);
      if (!caja) return;
      for (const hijo of caja === "pagina" ? [document.body] : caja.children) crece.observe(hijo);
    };

    medir();
    const dejarDeOir = oirTeclado(medir);
    document.addEventListener("focusin", alEnfocar);
    document.addEventListener("focusout", alSalir);
    return () => {
      clearTimeout(espera);
      dejarDeOir();
      document.removeEventListener("focusin", alEnfocar);
      document.removeEventListener("focusout", alSalir);
      crece.disconnect();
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
