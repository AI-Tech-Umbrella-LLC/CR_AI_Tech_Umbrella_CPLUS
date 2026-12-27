"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

import { sePuedeRepartir, type IngresoARepartir } from "@/lib/dia-de-pago/reparto";

import type { IngresoDelMes } from "../../lib/dia-de-pago-datos";
import { diaYMes, dinero } from "../../lib/dia-de-pago-v2";

const RepartirIngresoV2 = dynamic(() =>
  import("./repartir-ingreso-v2").then((m) => m.RepartirIngresoV2),
);

/** Cuántos ingresos se listan de entrada. */
const A_LA_VISTA = 3;

/**
 * Flujo · Ingresos con día de pago (H-08): cada ingreso del mes, para repartirlo. También lo ofrece
 * justo después de anotar uno en la hoja de su fuente, que avisa con `ca:ingreso-anotado`. Un ingreso
 * que llega por otro lado (otra persona del hogar, el correo del banco) aparece en la lista y no abre
 * nada. Sin ingresos no dibuja nada, pero sigue atenta.
 */
export function IngresosParaRepartirV2({ ingresos }: { ingresos: IngresoDelMes[] }) {
  const [reparto, setReparto] = useState<{
    vez: number;
    ingreso: IngresoARepartir;
    paso: "oferta" | "montos";
  } | null>(null);
  const [abierta, setAbierta] = useState(false);
  const [todos, setTodos] = useState(false);
  const lista = useRef<HTMLDivElement>(null);

  const abrir = (ingreso: IngresoARepartir, paso: "oferta" | "montos") => {
    setReparto((r) => ({ vez: (r?.vez ?? 0) + 1, ingreso, paso }));
    setAbierta(true);
  };

  useEffect(() => {
    const ofrecer = (e: Event) => {
      const { detail } = e as CustomEvent<IngresoARepartir>;
      if (sePuedeRepartir(detail.moneda)) abrir(detail, "oferta");
    };
    window.addEventListener("ca:ingreso-anotado", ofrecer);
    return () => window.removeEventListener("ca:ingreso-anotado", ofrecer);
  }, []);

  const visibles = todos ? ingresos : ingresos.slice(0, A_LA_VISTA);

  return (
    <>
      {ingresos.length > 0 ? (
        <div className="mk-card" style={{ paddingBottom: 6 }} data-repartir-ingresos>
          <h2 className="mk-h2">Repartir un ingreso</h2>
          <div className="mk-rows" ref={lista}>
            {visibles.map((i) => (
              <button
                type="button"
                key={i.id}
                className="mk-row mkv-renglon-tocable"
                aria-haspopup="dialog"
                onClick={() => abrir(i, "montos")}
              >
                <span className="mk-t">
                  <b>{i.nombre}</b>
                  <span>
                    {dinero(i.monto, i.moneda)}, {diaYMes(i.fecha)}
                  </span>
                </span>
                <span className="mk-lk">Repartir este ingreso</span>
              </button>
            ))}
          </div>
          {ingresos.length > visibles.length ? (
            <button
              type="button"
              className="mk-pl"
              style={{ alignSelf: "center", marginBottom: 10 }}
              onClick={() => {
                setTodos(true);
                // El botón se va: el foco pasa al primer ingreso que apareció.
                requestAnimationFrame(() =>
                  lista.current?.querySelectorAll("button")[A_LA_VISTA]?.focus(),
                );
              }}
            >
              Ver los {ingresos.length} ingresos
            </button>
          ) : null}
        </div>
      ) : null}
      {reparto ? (
        <RepartirIngresoV2
          key={reparto.vez}
          ingreso={reparto.ingreso}
          primerPaso={reparto.paso}
          abierta={abierta}
          alCerrar={() => setAbierta(false)}
        />
      ) : null}
    </>
  );
}
