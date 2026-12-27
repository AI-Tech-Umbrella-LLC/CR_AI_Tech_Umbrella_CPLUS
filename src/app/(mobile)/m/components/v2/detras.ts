/**
 * La app «detrás» de una hoja: en el mockup (`.app.behind`), mientras hay una hoja abierta la app
 * se encoge al 93 %, baja 6 px y se atenúa, con el resorte de la hoja, y vuelve al cerrarla.
 *
 * En el mockup la app entera es UNA caja clavada al marco del teléfono. Acá no: la pantalla
 * fluye y se desplaza, y la barra, el «+» y los avisos van fijos por separado. Encoger un
 * contenedor común rompería lo que va fijo adentro (deja de estar clavado a la ventana), así que
 * se encoge cada pieza por su cuenta, todas alrededor del MISMO punto de la ventana —el centro a
 * lo ancho y el 40 % a lo alto, como el mockup—: a la vista es una sola superficie que se achica.
 *
 * Se usan las propiedades `scale` y `translate`, no `transform`: se suman a la transformación que
 * cada pieza ya tenga (el centrado del «+», la píldora de la barra) en vez de reemplazarla.
 */

/** Lo que se achica: el contenido de la pantalla y todo lo que flota fijo sobre ella. */
const QUE_QUEDA_DETRAS = [
  ".m-shell .mk-app > .mk-sc",
  ".m-shell .ms2-barra",
  // En la computadora van fijos sobre la barra lateral: si se quedan, la barra se ve desarmada.
  ".m-shell .ms2-buscar",
  ".m-shell .ms2-cuenta",
  ".m-shell .m-fab",
  ".m-shell .legal-accept-bar",
  ".m-shell .m-rhythm-nudge",
].join(", ");

/** El punto de la ventana alrededor del que se achica todo: el `transform-origin` del mockup. */
const ORIGEN = { x: 0.5, y: 0.4 } as const;
/** Cuánto dura la vuelta: el resorte de 500 ms y un margen. */
const VUELTA_MS = 600;

let hojasAbiertas = 0;
let reloj: ReturnType<typeof setTimeout> | undefined;

function ponerDetras() {
  clearTimeout(reloj);
  const contenido = document.querySelector<HTMLElement>(".m-shell .mk-app > .mk-sc");
  // Solo sobre una pantalla del mockup. Y no en el Asesor: su compositor va clavado a la ventana
  // DENTRO del contenido, y un contenido transformado lo soltaría de ahí.
  if (!contenido || contenido.querySelector("[data-asesor-v2]")) return;
  const x = window.innerWidth * ORIGEN.x;
  const y = window.innerHeight * ORIGEN.y;
  for (const pieza of document.querySelectorAll<HTMLElement>(QUE_QUEDA_DETRAS)) {
    // Si todavía está volviendo de la hoja anterior, su origen sigue siendo el bueno: medirla a
    // medio camino lo correría.
    if (!pieza.classList.contains("mkv-vuelve")) {
      const caja = pieza.getBoundingClientRect();
      pieza.style.transformOrigin = `${x - caja.left}px ${y - caja.top}px`;
    }
    pieza.classList.remove("mkv-vuelve");
    pieza.classList.add("mkv-detras");
  }
}

function volverAdelante() {
  for (const pieza of document.querySelectorAll<HTMLElement>(".mkv-detras")) {
    pieza.classList.add("mkv-vuelve");
    pieza.classList.remove("mkv-detras");
  }
  // Terminada la vuelta, cada pieza recupera su origen de siempre: el «+» se achica al tocarlo
  // alrededor de su centro, no de un punto de la ventana.
  reloj = setTimeout(() => {
    for (const pieza of document.querySelectorAll<HTMLElement>(".mkv-vuelve")) {
      pieza.classList.remove("mkv-vuelve");
      pieza.style.transformOrigin = "";
    }
  }, VUELTA_MS);
}

/**
 * Avisa que se abrió una hoja; devuelve cómo avisar que se cerró. La app queda detrás mientras
 * haya al menos una abierta: una elección que se abre sobre la hoja de registrar no la achica
 * dos veces, y al cerrarla la app sigue detrás de la primera.
 */
export function unaHojaAbierta(): () => void {
  hojasAbiertas += 1;
  if (hojasAbiertas === 1) ponerDetras();
  let cerrada = false;
  return () => {
    if (cerrada) return;
    cerrada = true;
    hojasAbiertas -= 1;
    if (hojasAbiertas === 0) volverAdelante();
  };
}
