"use client";

import { useState, type PointerEvent, type ReactNode } from "react";

import type { DiaDelRitmo } from "../../lib/hoy-panel-v2";

/**
 * «Ritmo del mes» que se explora con el dedo (`scrub` del mockup `Movimiento.dc.html`): al apoyar
 * y arrastrar sobre el gráfico aparecen el cursor (`cx`) y la etiqueta (`tip`) del día más
 * cercano, con lo gastado hasta ese día y lo que marcaba el ritmo ideal. Al soltar, se van.
 *
 * El gráfico lo dibuja el servidor y llega como `children`; acá solo se elige el día. Qué dice
 * cada día y dónde va ya viene resuelto (`exploracionDelRitmo`).
 */
export function RitmoExplorableV2({
  dias,
  children,
}: {
  /** Los días que se pueden explorar, del 1 a hoy. */
  dias: DiaDelRitmo[];
  children: ReactNode;
}) {
  const [elegido, setElegido] = useState<DiaDelRitmo | null>(null);

  const explorar = (e: PointerEvent<HTMLDivElement>) => {
    const caja = e.currentTarget.getBoundingClientRect();
    if (!(caja.width > 0) || dias.length === 0) return;
    const donde = ((e.clientX - caja.left) / caja.width) * 100;
    let cercano = dias[0]!;
    for (const d of dias)
      if (Math.abs(d.izquierda - donde) < Math.abs(cercano.izquierda - donde)) cercano = d;
    if (cercano.dia !== elegido?.dia) setElegido(cercano);
  };
  const soltar = () => setElegido(null);

  return (
    <div
      className="mk-ch mk-scr"
      onPointerDown={explorar}
      onPointerMove={explorar}
      onPointerLeave={soltar}
      onPointerUp={(e) => {
        // Con el dedo, soltar es irse; con el ratón el cursor sigue encima y la etiqueta también.
        if (e.pointerType !== "mouse") soltar();
      }}
      onPointerCancel={soltar}
      data-ritmo-explorable
    >
      {children}
      {elegido ? (
        <>
          <div className="mk-cx" style={{ left: `${elegido.izquierda}%` }} />
          <div className="mk-tip" style={{ left: `${elegido.etiqueta}%` }} role="status">
            {elegido.texto}
          </div>
        </>
      ) : null}
    </div>
  );
}
