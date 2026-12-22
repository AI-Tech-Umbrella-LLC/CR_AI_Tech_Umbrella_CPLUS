"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";

import { CandadoPlan } from "../candado-plan";
import { useCrecimientoBloqueado } from "../crecimiento-context";
import type { VistaV2 } from "./pantalla-v2";

/** El margen de la pantalla (`sc`): las vistas llegan hasta él, como en el mockup. */
const MARGEN = 20;

/**
 * Las vistas de un núcleo (`seg` del mockup). De cliente por una sola cosa: cuando la vista activa
 * no entra en el ancho de la ventana, la tira arranca corrida hasta el final, que es como el
 * mockup dibuja «Transacciones», «Recurrentes», «Libertad» e «Indicadores»
 * (`justify-content:flex-end`). Acá la tira se desliza, así que se corre de verdad en vez de
 * alinearse: lo que queda a la izquierda se alcanza deslizando.
 */
export function VistasNavV2({ vistas, etiqueta }: { vistas: VistaV2[]; etiqueta?: string }) {
  const bloqueado = useCrecimientoBloqueado();
  const nav = useRef<HTMLElement>(null);
  const activa = vistas.find((v) => v.activa)?.href;

  useLayoutEffect(() => {
    const tira = nav.current;
    const actual = tira?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!tira || !actual) return;
    const fin = actual.offsetLeft + actual.offsetWidth - tira.scrollLeft;
    if (fin > tira.clientWidth - MARGEN) tira.scrollLeft = tira.scrollWidth - tira.clientWidth;
  }, [activa]);

  return (
    <nav className="mk-seg" aria-label={etiqueta} ref={nav}>
      {vistas.map((v) => (
        <Link
          key={v.href}
          href={v.href}
          className={v.activa ? "mk-on" : undefined}
          aria-current={v.activa ? "page" : undefined}
        >
          {v.etiqueta}
          {bloqueado && v.requiereCrecimiento ? <CandadoPlan /> : null}
        </Link>
      ))}
    </nav>
  );
}
