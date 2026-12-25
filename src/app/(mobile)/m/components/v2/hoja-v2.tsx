"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { unaHojaAbierta } from "./detras";

/**
 * Dónde se montan la hoja y el aviso: una capa fija del tamaño de la ventana, hermana de la
 * pantalla dentro del shell. En el mockup son hijas del marco del teléfono (`ph`), encima de la
 * pantalla (`app`); acá el marco es la ventana. La capa lleva `mk-ph` para heredar los colores y
 * el tema del mockup.
 */
function useCapa(): Element | null {
  const [capa, setCapa] = useState<Element | null>(null);
  useEffect(() => {
    setCapa(document.querySelector(".m-shell") ?? document.body);
  }, []);
  return capa;
}

/**
 * La hoja del mockup (`sh mv` sobre `dim`): sube desde abajo con el resorte del mockup, con su
 * agarre, su título y su botón de cerrar. Es un diálogo de verdad: toma el foco al abrirse, lo
 * devuelve al cerrarse, se cierra con Escape o tocando afuera, y mientras está cerrada no existe
 * para el teclado ni para un lector de pantalla: `inert` la saca del foco y `aria-hidden` del
 * árbol de accesibilidad (cerrada sigue en el documento, fuera de la vista, para poder subir con
 * el resorte del mockup; sin `aria-hidden` seguía contando como un diálogo abierto).
 */
export function HojaV2({
  abierta,
  titulo,
  encabezado,
  alCerrar,
  children,
}: {
  abierta: boolean;
  /** Cómo se anuncia la hoja; también es su título a la vista, salvo que lleve `encabezado`. */
  titulo: string;
  /** Lo que va en lugar del título, junto al botón de cerrar (los tipos de la hoja de registrar). */
  encabezado?: ReactNode;
  alCerrar: () => void;
  children: ReactNode;
}) {
  const capa = useCapa();
  const hoja = useRef<HTMLDivElement>(null);
  const volverA = useRef<HTMLElement | null>(null);

  // Quien usa la hoja suele pasar una función nueva en cada pintada. El foco se toma al ABRIR y se
  // devuelve al CERRAR, no cada vez que esa función cambia: si no, tocar cualquier cosa dentro de
  // la hoja (una tecla del monto) le sacaba el foco al botón y lo mandaba a la hoja entera.
  const cerrar = useRef(alCerrar);
  useEffect(() => {
    cerrar.current = alCerrar;
  });
  useEffect(() => {
    if (!abierta) return;
    volverA.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    hoja.current?.focus({ preventScroll: true });
    const conEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") cerrar.current();
    };
    document.addEventListener("keydown", conEscape);
    // Mientras la hoja está abierta, la app queda «detrás», como en el mockup.
    const alCerrarse = unaHojaAbierta();
    return () => {
      document.removeEventListener("keydown", conEscape);
      alCerrarse();
      volverA.current?.focus({ preventScroll: true });
    };
  }, [abierta]);

  if (!capa) return null;
  return createPortal(
    <div className="mk-ph mkv-capa" data-hoja-v2={abierta ? "abierta" : "cerrada"}>
      <button
        type="button"
        className={abierta ? "mk-dim mk-on" : "mk-dim"}
        aria-label="Cerrar la hoja"
        tabIndex={-1}
        onClick={alCerrar}
      />
      <div
        ref={hoja}
        className={abierta ? "mk-sh mk-mv mk-on" : "mk-sh mk-mv"}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        tabIndex={-1}
        inert={!abierta}
        aria-hidden={abierta ? undefined : true}
      >
        <span className="mk-grab" />
        <div className="mk-r mk-sp">
          {encabezado ?? <h2 className="mk-h3">{titulo}</h2>}
          <button type="button" className="mk-ib" aria-label="Cerrar" onClick={alCerrar}>
            <svg className="mk-ic" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>,
    capa,
  );
}

/** Cuánto queda a la vista el aviso, como en el mockup. */
const DURACION_DEL_AVISO = 2400;
/** Un aviso de dos renglones (cuánto queda en el sobre) pide más tiempo para leerlo. */
const DURACION_DEL_AVISO_LARGO = 4000;
const LARGO_DE_UN_RENGLON = 40;

/**
 * El aviso del mockup (`toast`): baja desde arriba, dice una cosa y se va solo. Devuelve el nodo
 * para montar y la función que lo muestra.
 */
export function useAvisoV2(): [ReactNode, (texto: string, tono?: "bien" | "mal") => void] {
  const capa = useCapa();
  const [aviso, setAviso] = useState<{ texto: string; tono: "bien" | "mal"; a: boolean }>({
    texto: "",
    tono: "bien",
    a: false,
  });

  // Se retira solo. El reloj cuelga de lo que está a la vista y no de quien lo pidió: cada aviso
  // nuevo lo reinicia, y si la pantalla se desmonta y vuelve con el aviso puesto, el reloj vuelve
  // con ella (antes se perdía y el aviso quedaba para siempre).
  useEffect(() => {
    if (!aviso.a) return;
    const reloj = setTimeout(
      () => setAviso((v) => ({ ...v, a: false })),
      aviso.texto.length > LARGO_DE_UN_RENGLON ? DURACION_DEL_AVISO_LARGO : DURACION_DEL_AVISO,
    );
    return () => clearTimeout(reloj);
  }, [aviso]);

  const mostrar = useCallback((texto: string, tono: "bien" | "mal" = "bien") => {
    setAviso({ texto, tono, a: true });
  }, []);

  const nodo = capa
    ? createPortal(
        <div className="mk-ph mkv-capa mkv-capa-aviso">
          <div className={aviso.a ? "mk-toast mk-on" : "mk-toast"} role="status">
            <svg className="mk-ic mk-s" viewBox="0 0 24 24" aria-hidden="true">
              <path d={aviso.tono === "bien" ? "M5 12l5 5 9-10" : "M12 8v5M12 16.5v.5"} />
            </svg>
            {aviso.texto}
          </div>
        </div>,
        capa,
      )
    : null;
  return [nodo, mostrar];
}
