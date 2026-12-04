"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

import { ATRIBUTO } from "../../lib/cuenta-v2";
import {
  DURACION_DE_LA_RUEDA,
  cuadroDeLaRueda,
  escribirCifra,
  ruedaEntre,
} from "../../lib/rueda-v2";

/** Parte «₡505.000» en símbolo y cifra: el mockup pinta el símbolo más chico y en gris. */
export function partesDeImporte(texto: string): { simbolo: string; cifra: string } {
  const m = /^([^\d]*)(.*)$/.exec(texto);
  return { simbolo: (m?.[1] ?? "").trim(), cifra: m?.[2] ?? texto };
}

/** Quien pidió menos movimiento —en el sistema o en Cuenta— ve la cifra nueva de una vez. */
function sinMovimiento(): boolean {
  return (
    document.documentElement.hasAttribute(ATRIBUTO.reducirMovimiento) ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * La cifra grande de una pantalla (`big` del mockup): el símbolo más chico y en gris, y el número
 * en 46 px. `--mk-largo` le dice a la hoja cuántos caracteres tiene, para que un importe de nueve
 * cifras se achique hasta caber en un teléfono angosto en vez de cortarse (`mockup-v2-vivo.css`).
 *
 * Cuando la cifra cambia con la pantalla abierta —se registró un movimiento, se cambió de mes—,
 * rueda de la anterior a la nueva (`roll` del mockup). Al llegar no rueda: está la que es.
 */
export function CifraQueRuedaV2({ texto }: { texto: string }) {
  // Lo que está a la vista y hacia qué cifra va. Cuando llega una cifra nueva, lo que está a la
  // vista NO cambia en esa pintada: desde ahí arranca la rueda. (Ajustar el estado al cambiar una
  // propiedad se hace al pintar, no en un efecto: si no, la cifra nueva se vería un instante antes
  // de volver atrás para rodar.)
  const [estado, setEstado] = useState({ hacia: texto, aLaVista: texto });
  if (estado.hacia !== texto) {
    setEstado({
      hacia: texto,
      aLaVista: ruedaEntre(estado.aLaVista, texto) ? estado.aLaVista : texto,
    });
  }
  const desdeDonde = useRef(estado.aLaVista);
  desdeDonde.current = estado.aLaVista;

  useEffect(() => {
    const rueda = ruedaEntre(desdeDonde.current, texto);
    if (!rueda) return;
    const llegar = () => setEstado({ hacia: texto, aLaVista: texto });
    let pedido: number;
    if (sinMovimiento()) {
      pedido = requestAnimationFrame(llegar);
      return () => cancelAnimationFrame(pedido);
    }
    const inicio = performance.now();
    pedido = requestAnimationFrame(function paso(ahora) {
      const progreso = (ahora - inicio) / DURACION_DE_LA_RUEDA;
      if (progreso >= 1) return llegar();
      setEstado({
        hacia: texto,
        aLaVista: escribirCifra(rueda.forma, cuadroDeLaRueda(rueda.desde, rueda.hasta, progreso)),
      });
      pedido = requestAnimationFrame(paso);
    });
    return () => cancelAnimationFrame(pedido);
  }, [texto]);

  const aLaVista = estado.hacia === texto ? estado.aLaVista : texto;
  const { simbolo, cifra } = partesDeImporte(aLaVista);
  // El tamaño lo fija la cifra FINAL: mientras rueda, la letra no cambia de cuerpo.
  const largo = partesDeImporte(texto).cifra.length + 1;
  return (
    <div className="mk-big" style={{ "--mk-largo": largo } as CSSProperties}>
      <span className="mk-tm" style={{ fontSize: 26, marginRight: 2 }}>
        {simbolo}
      </span>
      {cifra}
    </div>
  );
}
