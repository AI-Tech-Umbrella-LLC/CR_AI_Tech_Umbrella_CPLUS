"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

import { useCommandPalette } from "@/hooks/use-command-palette";

import { EVENTO_PALETA } from "../lib/eventos-v2";
import { useCrecimientoBloqueado } from "./crecimiento-context";

/**
 * La paleta va en su propio trozo de JS y se pide recién al abrirla por primera vez: está en todas
 * las pantallas y no tiene por qué pesarle a su arranque (el presupuesto de peso por ruta).
 */
const PaletaV2 = dynamic(() => import("./sistema/paleta-v2").then((m) => m.PaletaV2), {
  ssr: false,
});

/** Abre «Buscar o ir a…» desde un botón cualquiera del shell v2. */
export function abrirPaleta(): void {
  window.dispatchEvent(new Event(EVENTO_PALETA));
}

/** El ícono de búsqueda de la cabecera de Hoy, en el teléfono: abre la misma paleta. */
export function BotonBuscarV2() {
  return (
    <button
      type="button"
      className="mk-ib"
      aria-label="Buscar o ir a…"
      aria-haspopup="dialog"
      onClick={abrirPaleta}
      data-buscar-hoy
    >
      <svg className="mk-ic" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
    </button>
  );
}

/**
 * «Buscar o ir a…» en todo el shell v2 (doc 22, PR 1). Montado una vez, junto a la barra:
 *  · en el escritorio, un botón «Buscar» al pie de la barra lateral, con su atajo a la vista;
 *  · en cualquier tamaño, ⌘K o Ctrl+K (el mismo hook de la web anterior, ya probado);
 *  · en el teléfono, el ícono de búsqueda de la cabecera de Hoy (`abrirPaleta`).
 */
export function BuscarV2() {
  const boton = useRef<HTMLButtonElement>(null);
  const paleta = useCommandPalette(true, boton);
  const conCrecimiento = !useCrecimientoBloqueado();
  const { abrir } = paleta;
  // Se monta la primera vez que se abre, y después se queda (cerrar no la desarma).
  const [usada, setUsada] = useState(false);
  useEffect(() => {
    if (paleta.abierta) setUsada(true);
  }, [paleta.abierta]);
  // En el Mac, ⌘K; en el resto, Ctrl K. Se decide al montar: el servidor no sabe dónde corre.
  const [atajo, setAtajo] = useState("⌘K");
  useEffect(() => {
    if (!/Mac|iPhone|iPad/.test(navigator.platform)) setAtajo("Ctrl K");
  }, []);

  useEffect(() => {
    const alPedir = () => abrir();
    window.addEventListener(EVENTO_PALETA, alPedir);
    return () => window.removeEventListener(EVENTO_PALETA, alPedir);
  }, [abrir]);

  return (
    <>
      <button
        ref={boton}
        type="button"
        className="ms2-buscar"
        aria-keyshortcuts="Meta+K Control+K"
        onClick={paleta.abrir}
      >
        <svg className="ms2-ico" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <span className="ms2-buscar-nombre">Buscar</span>
        <kbd className="ms2-buscar-atajo" aria-hidden="true">
          {atajo}
        </kbd>
      </button>
      {usada ? (
        <PaletaV2
          abierta={paleta.abierta}
          alCerrar={paleta.cerrar}
          conCrecimiento={conCrecimiento}
        />
      ) : null}
    </>
  );
}
