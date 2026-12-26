"use client";

import { useState, useTransition } from "react";

import { pedirAvisoDeAperturaAction } from "@/lib/planes/aviso-apertura-actions";

/** «Avisame cuando abra»: dice que quedó solo cuando el servidor confirma que lo guardó. */
export function AvisoAperturaV2({ yaPedido }: { yaPedido: boolean }) {
  const [pedido, setPedido] = useState(yaPedido);
  const [fallo, setFallo] = useState(false);
  const [guardando, guardar] = useTransition();

  const pedir = () => {
    setFallo(false);
    guardar(async () => {
      const r = await pedirAvisoDeAperturaAction().catch(() => ({ ok: false }));
      setPedido(r.ok);
      setFallo(!r.ok);
    });
  };

  return (
    <>
      <button
        type="button"
        className={pedido ? "mk-btn mk-sec" : "mk-btn"}
        onClick={pedir}
        disabled={pedido || guardando}
        aria-busy={guardando}
      >
        {pedido ? "Listo, te avisamos" : guardando ? "Guardando…" : "Avisame cuando abra"}
      </button>
      <p className="mk-note mk-c" style={{ fontSize: 12.5 }} role="status">
        {fallo
          ? "No pudimos guardarlo. Probá de nuevo."
          : pedido
            ? "Te escribimos una sola vez, al correo de tu cuenta."
            : "Un solo correo, el día que puedas empezar."}
      </p>
    </>
  );
}
