import { capacitorPlatform } from "@/lib/capacitor/native";

/**
 * Cuánto tapa el teclado del teléfono. LA ÚNICA medición de `/m`: todo lo que tenga que quedar por
 * encima del teclado sale de acá (las hojas, el compositor del Asesor, las pantallas de entrada).
 *
 * Por qué no alcanza `visualViewport`: en la app de iOS el shell usa `KeyboardResize.None`, y el
 * plugin de teclado de Capacitor le quita al WebView los avisos del teclado del sistema
 * (`removeObserver` de `UIKeyboardWillShow…` en `KeyboardPlugin.m`). El WebView no se entera de que
 * hay teclado y `visualViewport.height` NO cambia: en Safari funciona y en la app no. El dato lo da
 * el plugin, con los eventos `keyboardWillShow` / `keyboardWillHide` que dispara en `window`.
 *
 * En Android la ventana se achica sola (adjustResize): los eventos del plugin se ignoran, porque
 * sumarlos contaría el teclado dos veces.
 */

/**
 * Cuánto tapa, en px, según la ventana visible. `innerHeight` sigue siendo la pantalla entera y
 * `visualViewport.height` es solo lo que queda por encima del teclado.
 */
export function altoTeclado(innerHeight: number, vvHeight: number, vvOffsetTop: number): number {
  const tapa = Math.round(innerHeight - vvHeight - vvOffsetTop);
  // Menos de 80 px no es un teclado (barras del navegador, redondeos): no se reserva nada.
  return tapa >= 80 ? tapa : 0;
}

/** El alto que dijo el plugin de iOS; 0 cerrado. */
let nativo = 0;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

/** El plugin pone el dato en el evento mismo; otras versiones, en `detail`. */
export function altoDelEvento(e: Event): number {
  const ev = e as Event & { keyboardHeight?: unknown; detail?: { keyboardHeight?: unknown } };
  const alto = Number(ev.keyboardHeight ?? ev.detail?.keyboardHeight ?? 0);
  return Number.isFinite(alto) && alto > 0 ? Math.round(alto) : 0;
}

function alAbrir(e: Event) {
  if (capacitorPlatform() !== "ios") return;
  nativo = altoDelEvento(e);
  avisar();
}
function alCerrar() {
  nativo = 0;
  avisar();
}

const ABRE = ["keyboardWillShow", "keyboardDidShow"] as const;
const CIERRA = ["keyboardWillHide", "keyboardDidHide"] as const;

/** Avisa cada vez que el teclado aparece, cambia de alto o se va. Devuelve cómo dejar de oír. */
export function oirTeclado(alCambiar: () => void): () => void {
  if (oyentes.size === 0) {
    for (const n of ABRE) window.addEventListener(n, alAbrir);
    for (const n of CIERRA) window.addEventListener(n, alCerrar);
    window.visualViewport?.addEventListener("resize", avisar);
    window.visualViewport?.addEventListener("scroll", avisar);
  }
  oyentes.add(alCambiar);
  return () => {
    oyentes.delete(alCambiar);
    if (oyentes.size > 0) return;
    for (const n of ABRE) window.removeEventListener(n, alAbrir);
    for (const n of CIERRA) window.removeEventListener(n, alCerrar);
    window.visualViewport?.removeEventListener("resize", avisar);
    window.visualViewport?.removeEventListener("scroll", avisar);
    nativo = 0;
  };
}

/** Cuánto tapa ahora mismo, en px desde el borde de abajo de la ventana; 0 sin teclado. */
export function tapaElTeclado(): number {
  const vv = window.visualViewport;
  // Con la página ampliada la ventana visible también se achica, y eso no es un teclado.
  const porVentana =
    vv && vv.scale <= 1.01 ? altoTeclado(window.innerHeight, vv.height, vv.offsetTop) : 0;
  return Math.max(porVentana, nativo);
}

/** Cuánto corrió el navegador la ventana visible hacia abajo (en la app, casi siempre 0). */
export function corrimientoVisible(): number {
  const vv = window.visualViewport;
  return vv && vv.scale <= 1.01 ? Math.round(vv.offsetTop) : 0;
}
