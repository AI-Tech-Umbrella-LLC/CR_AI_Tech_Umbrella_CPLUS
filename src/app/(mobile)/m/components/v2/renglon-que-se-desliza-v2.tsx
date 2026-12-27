"use client";

import { useRef, useState, type PointerEvent } from "react";

import { vibrar } from "@/lib/capacitor/haptica";

import type { FilaDeMovimiento } from "../../lib/flujo-transacciones-v2";
import { GlifoV2 } from "./glifo-v2";

/*
 * El renglón de un movimiento y el que se desliza, de Flujo · Transacciones. Viven aparte de la
 * lista para que la vitrina de movimiento (`/m/dev/movimiento`) use el mismo renglón sin arrastrar
 * la lista entera, sus acciones de servidor ni su peso.
 */

/** Lo que se corre un renglón para dejar ver «Sobre» y «Borrar»: 72 px cada uno, como el mockup. */
const CORRIDA = 144;

/**
 * Si soltar en `corrido` dejaría el renglón abierto: un tercio del recorrido para abrir, dos tercios
 * para cerrar uno abierto (no hace falta arrastrar hasta el final). Es el umbral que vibra al cruzarse.
 */
export function quedariaAbierto(desde: number, corrido: number): boolean {
  return desde === 0 ? corrido < -CORRIDA / 3 : corrido < (-CORRIDA * 2) / 3;
}

/** Lo que lleva un renglón, con las clases del mockup: la burbuja, el texto y el importe. */
export function ContenidoDelMovimiento({ fila }: { fila: FilaDeMovimiento }) {
  return (
    <>
      <span className={fila.sinSobre ? "mk-bub mk-warn" : fila.entra ? "mk-bub mk-pos" : "mk-bub"}>
        <GlifoV2 glifo={fila.glifo} />
      </span>
      <span className="mk-t">
        <b>{fila.titulo}</b>
        <span>{fila.detalle}</span>
      </span>
      <span className={fila.entra ? "mk-a mk-tp" : "mk-a"}>{fila.monto}</span>
    </>
  );
}

/**
 * Un renglón que se puede gestionar: deslizado a la izquierda deja ver «Sobre» y «Borrar», como en
 * el mockup. Tocarlo abre la hoja del movimiento —corregir, cambiar de sobre, duplicar o borrar—,
 * así todo lo del deslizado también se alcanza con teclado o con un lector de pantalla. Si le
 * falta el sobre, el toque lo asigna, como dice su renglón.
 */
export function RenglonQueSeDesliza({
  fila,
  abierta,
  alAbrir,
  alPedirSobre,
  alPedirBorrar,
  alPedirEditar,
}: {
  fila: FilaDeMovimiento;
  abierta: boolean;
  alAbrir: (abrir: boolean) => void;
  alPedirSobre: () => void;
  alPedirBorrar: () => void;
  alPedirEditar: () => void;
}) {
  const gesto = useRef<{
    x: number;
    y: number;
    desde: number;
    arrastra: boolean;
    /** De qué lado del umbral está el dedo: cruzarlo vibra una vez (doc 21). */
    abriria: boolean;
  } | null>(null);
  const huboArrastre = useRef(false);
  const [corrido, setCorrido] = useState<number | null>(null);

  const alBajar = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    huboArrastre.current = false;
    gesto.current = {
      x: e.clientX,
      y: e.clientY,
      desde: abierta ? -CORRIDA : 0,
      arrastra: false,
      abriria: abierta,
    };
  };
  const alMover = (e: PointerEvent<HTMLButtonElement>) => {
    const g = gesto.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    if (!g.arrastra) {
      // Un gesto es de costado cuando avanza más a lo ancho que a lo alto; si no, es la página.
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - g.y)) return;
      g.arrastra = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const nuevo = Math.max(-CORRIDA, Math.min(0, g.desde + dx));
    const abriria = quedariaAbierto(g.desde, nuevo);
    if (abriria !== g.abriria) {
      g.abriria = abriria;
      vibrar("seleccion");
    }
    setCorrido(nuevo);
  };
  const alSoltar = () => {
    const g = gesto.current;
    gesto.current = null;
    if (!g?.arrastra) return;
    huboArrastre.current = true;
    const fin = corrido ?? g.desde;
    setCorrido(null);
    // Se abre o se cierra con un tercio del recorrido: no hace falta arrastrar hasta el final.
    alAbrir(quedariaAbierto(g.desde, fin));
  };

  const clases = [
    "mkv-desliza",
    abierta ? "mkv-abierta" : "",
    corrido !== null ? "mkv-arrastra" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={clases} data-movimiento={fila.id}>
      <button
        type="button"
        className="mk-row"
        aria-haspopup="dialog"
        style={corrido !== null ? { transform: `translateX(${corrido}px)` } : undefined}
        onPointerDown={alBajar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onClick={(e) => {
          // El toque que cierra un arrastre no cuenta como toque. Con teclado (`detail` 0) no hay
          // arrastre posible: ese siempre cuenta.
          const fueArrastre = huboArrastre.current && e.detail !== 0;
          huboArrastre.current = false;
          if (fueArrastre) return;
          // Corrido, el toque lo vuelve a su lugar. Si no, abre lo suyo: sin sobre, la hoja de
          // sobres (lo dice su renglón); con sobre, la hoja del movimiento para corregirlo.
          if (abierta) alAbrir(false);
          else if (fila.sinSobre) alPedirSobre();
          else alPedirEditar();
        }}
      >
        <ContenidoDelMovimiento fila={fila} />
      </button>
      <div className="mk-r mkv-acciones" inert={!abierta && corrido === null}>
        <button type="button" className="mkv-sobre" onClick={alPedirSobre}>
          Sobre
        </button>
        <button type="button" className="mkv-borrar" onClick={alPedirBorrar}>
          Borrar
        </button>
      </div>
    </div>
  );
}
