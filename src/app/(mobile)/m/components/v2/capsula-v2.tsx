"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import type { CapsulaALaVista } from "@/lib/capsulas/motor";

import { anotarCapsula } from "../../lib/capsulas-acciones";
import { HojaV2 } from "./hoja-v2";
import { IconoV2 } from "./pantalla-v2";

/**
 * Lo que pasó desde que se abrió la app. Al volver «Atrás», Next muestra la página que tenía guardada,
 * con el chip que el servidor eligió antes: con esto no reaparece uno descartado ni sale un segundo en
 * el día. Al recargar ya no hace falta, porque el servidor lee lo que quedó anotado.
 */
const respondidas = new Set<string>();
let delDia: { dia: string; id: string } | null = null;

/** Los avisos que flotan sobre la pantalla: el del ritmo del mes y el de los términos. */
const OTROS_AVISOS = ".m-rhythm-nudge, .legal-accept-bar";

/** Fuera del componente: en línea, volvería a tomar el foco en cada pintada. */
const enfocar = (n: HTMLElement | null) => n?.focus({ preventScroll: true });

/**
 * Una cápsula: el chip «¿Por qué…?» en el lugar de la acción y, al tocarlo, la misma hoja de los «?»
 * con el número de la persona, la explicación y un paso siguiente. Nunca se abre sola y se retira
 * mientras haya otro aviso. Al lado, la equis que la descarta.
 */
export function CapsulaV2({
  capsula,
  clase = "mk-pl",
}: {
  capsula: CapsulaALaVista;
  clase?: string;
}) {
  const { id, dia, pregunta, cuerpo, tuNumero, accion } = capsula;
  const [abierta, setAbierta] = useState(false);
  const [descartada, setDescartada] = useState(false);
  const [fuera, setFuera] = useState(false);
  const [conOtroAviso, setConOtroAviso] = useState(false);
  const chip = useRef<HTMLButtonElement>(null);
  const alaVista = !descartada && !fuera && !conOtroAviso;

  // Antes de pintar, para que no se vea aparecer y desaparecer.
  useLayoutEffect(() => {
    setFuera(respondidas.has(id) || (delDia?.dia === dia && delDia.id !== id));
    const mirar = () => setConOtroAviso(document.querySelector(OTROS_AVISOS) !== null);
    mirar();
    // El aviso del ritmo llega después que la pantalla, y se va cuando la persona lo responde.
    const cambios = new MutationObserver(mirar);
    cambios.observe(document.body, { childList: true, subtree: true });
    return () => cambios.disconnect();
  }, [id, dia]);

  // Gasta el turno del día solo si de verdad se vio: varias pantallas la llevan al final.
  useEffect(() => {
    if (!alaVista || !chip.current) return;
    const ojo = new IntersectionObserver(
      (entradas) => {
        if (!entradas.some((e) => e.isIntersecting)) return;
        ojo.disconnect();
        delDia = { dia, id };
        void anotarCapsula(id, "vista").catch(() => {});
      },
      { threshold: 1 },
    );
    ojo.observe(chip.current);
    return () => ojo.disconnect();
  }, [alaVista, id, dia]);

  const responder = (que: "abrir" | "descartar") => {
    respondidas.add(id);
    void anotarCapsula(id, que).catch(() => {});
  };

  return (
    <>
      {alaVista ? (
        <div
          className="mk-r"
          style={{ justifyContent: "center", flexWrap: "wrap", gap: 18 }}
          data-capsula={id}
        >
          <button
            ref={chip}
            type="button"
            className={clase}
            aria-haspopup="dialog"
            onClick={() => {
              setAbierta(true);
              responder("abrir");
            }}
          >
            {pregunta}
          </button>
          <button
            type="button"
            className="mkv-ayuda"
            aria-label={`Descartar «${pregunta}»`}
            onClick={() => {
              setDescartada(true);
              responder("descartar");
            }}
          >
            <IconoV2 chico className="mk-tm" d="M6 6l12 12M18 6L6 18" />
          </button>
        </div>
      ) : null}
      {/* El botón que tenía el foco ya no está: esto lo recibe y dice qué pasó. */}
      {descartada ? (
        <p className="sr-only" tabIndex={-1} ref={enfocar}>
          Explicación descartada
        </p>
      ) : null}
      <HojaV2 abierta={abierta} titulo={pregunta} alCerrar={() => setAbierta(false)}>
        {tuNumero ? <b style={{ overflowWrap: "anywhere" }}>{tuNumero}</b> : null}
        <p className="mk-sub" style={{ fontSize: 15 }}>
          {cuerpo}
        </p>
        <Link className="mk-btn" href={accion.href} onClick={() => setAbierta(false)}>
          {accion.texto}
        </Link>
      </HojaV2>
    </>
  );
}
