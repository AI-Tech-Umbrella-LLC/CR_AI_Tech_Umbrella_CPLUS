"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

// Ruta directa y no el barrel: componente de cliente, y el barrel re-exporta servicios.
import {
  reconcileBalanceAction,
  setOpeningBalanceAction,
} from "@/modules/financial-base/api/actions";
import { formatMoney } from "@/lib/format";

import {
  MONEDAS_DEL_SALDO,
  montoDelSaldo,
  saldoInicialDeLaHoja,
  type Liquidez,
} from "../../lib/ajuste-de-liquidez";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

/**
 * La píldora «Ajustar liquidez» de Flujo · Resumen y su hoja: sin saldo inicial, fijarlo (con su
 * moneda) con `setOpeningBalanceAction`; con saldo, ajustarlo al real de hoy con
 * `reconcileBalanceAction`, en la moneda principal. Las mismas acciones de la pantalla anterior.
 */
export function AjustarLiquidezV2({ liquidez }: { liquidez: Liquidez }) {
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const [pendiente, iniciar] = useTransition();
  const [abierta, setAbierta] = useState(false);
  const [texto, setTexto] = useState(() => saldoInicialDeLaHoja(liquidez));
  const [moneda, setMoneda] = useState(liquidez.moneda);
  const fijando = !liquidez.conSaldoInicial;

  const guardar = () => {
    const r = montoDelSaldo(texto);
    if (!r.ok) return avisar(r.error, "mal");
    iniciar(async () => {
      const res = fijando
        ? await setOpeningBalanceAction(r.monto, moneda)
        : await reconcileBalanceAction(r.monto);
      avisar(
        res.ok
          ? fijando
            ? "Saldo inicial guardado"
            : "Saldo ajustado"
          : (res.message ?? "No se pudo guardar. Probá de nuevo."),
        res.ok ? "bien" : "mal",
      );
      if (res.ok) {
        setAbierta(false);
        router.refresh();
      }
    });
  };

  return (
    <>
      <button
        type="button"
        className="mk-pl"
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
      >
        {fijando ? "Fijar saldo inicial" : "Ajustar liquidez"}
      </button>
      <HojaV2
        abierta={abierta}
        titulo={fijando ? "Saldo inicial" : "Ajustar liquidez"}
        alCerrar={() => setAbierta(false)}
      >
        <span className="mk-note">
          {fijando
            ? "Lo que tenés líquido hoy, en tus cuentas y en efectivo. Desde ahí se suma y se resta todo lo que entra y sale."
            : `Hoy la app calcula ${formatMoney(liquidez.saldo, liquidez.moneda, 0)}. Si tus cuentas dicen otra cosa, escribí lo real y se ajusta.`}
        </span>
        <label className="mk-fld">
          {fijando ? "¿Cuánto tenés líquido hoy?" : "Tu saldo real hoy"} (
          {fijando ? moneda : liquidez.moneda})
          <input
            inputMode="decimal"
            autoComplete="off"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
        </label>
        {fijando ? (
          <div className="mk-r" style={{ flexWrap: "wrap" }} role="group" aria-label="Moneda">
            {MONEDAS_DEL_SALDO.map((m) => (
              <button
                type="button"
                key={m}
                className={m === moneda ? "mk-pl mk-on" : "mk-pl"}
                aria-pressed={m === moneda}
                onClick={() => setMoneda(m)}
              >
                {m}
              </button>
            ))}
          </div>
        ) : null}
        <button type="button" className="mk-btn" disabled={pendiente} onClick={guardar}>
          Guardar
        </button>
      </HojaV2>
      {aviso}
    </>
  );
}
