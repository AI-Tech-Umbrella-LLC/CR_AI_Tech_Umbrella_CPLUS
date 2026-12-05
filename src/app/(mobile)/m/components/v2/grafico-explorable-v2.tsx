"use client";

import { useState, type PointerEvent, type ReactNode } from "react";

import { puntoMasCercano, type PuntoExplorable } from "../../lib/explorar-v2";

/**
 * Cualquier gráfico que cuenta algo a lo largo del tiempo, explorable con el dedo o con el
 * puntero: el `scrub` del mockup `Movimiento.dc.html` (`RitmoExplorableV2` lo hace para el ritmo
 * de Hoy). Al apoyar y arrastrar aparecen el cursor (`cx`), un punto sobre el trazo y la etiqueta
 * (`tip`) del momento más cercano; al soltar, se van.
 *
 * El gráfico lo dibuja quien lo usa y llega como `children`; acá solo se elige el punto. Qué dice
 * cada punto y dónde va ya viene resuelto por el motor de la pantalla (`lib/explorar-v2.ts`).
 */
export function GraficoExplorableV2({
  puntos,
  className,
  children,
  nombre,
}: {
  puntos: PuntoExplorable[];
  /** La clase del contenedor: `mk-ch` para un trazo; para barras, la envoltura `mkv-explorable`. */
  className: string;
  children: ReactNode;
  /** Para encontrarlo en las pruebas: `data-explorable="<nombre>"`. */
  nombre: string;
}) {
  const [elegido, setElegido] = useState<PuntoExplorable | null>(null);

  const explorar = (e: PointerEvent<HTMLDivElement>) => {
    const caja = e.currentTarget.getBoundingClientRect();
    if (!(caja.width > 0)) return;
    const cercano = puntoMasCercano(puntos, ((e.clientX - caja.left) / caja.width) * 100);
    if (cercano && cercano.clave !== elegido?.clave) setElegido(cercano);
  };
  const soltar = () => setElegido(null);

  return (
    <div
      className={`${className} mk-scr`}
      onPointerDown={explorar}
      onPointerMove={explorar}
      onPointerLeave={soltar}
      onPointerUp={(e) => {
        // Con el dedo, soltar es irse; con el ratón el cursor sigue encima y la etiqueta también.
        if (e.pointerType !== "mouse") soltar();
      }}
      onPointerCancel={soltar}
      data-explorable={nombre}
    >
      {children}
      {elegido ? (
        <>
          <div className="mk-cx" style={{ left: `${elegido.izquierda}%` }} />
          {elegido.arriba !== null ? (
            <span
              className="mkv-punto-explorado"
              style={{ left: `${elegido.izquierda}%`, top: `${elegido.arriba}%` }}
              aria-hidden="true"
            />
          ) : null}
          <div className="mk-tip" style={{ left: `${elegido.etiqueta}%` }} role="status">
            {elegido.texto}
          </div>
        </>
      ) : null}
    </div>
  );
}
