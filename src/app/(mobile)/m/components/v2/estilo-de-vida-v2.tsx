"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

// Ruta directa y no el barrel: componente de cliente, y el barrel re-exporta servicios.
import { setDesiredLifestyleAction } from "@/modules/wealth/api/actions";

import {
  MONEDAS_DEL_ESTILO,
  estiloInicial,
  montoDelEstilo,
  type EstiloDeVida,
} from "../../lib/estilo-de-vida";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

/**
 * La píldora «Estilo de vida» de Patrimonio · Libertad y su hoja: el gasto mensual de la vida que
 * se quiere vivir, con su moneda, guardado con `setDesiredLifestyleAction` (la acción de siempre).
 * Con él se calcula el número de libertad; al guardar, el camino se vuelve a dibujar.
 */
export function EstiloDeVidaV2({ estilo }: { estilo: EstiloDeVida }) {
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const [pendiente, iniciar] = useTransition();
  const [abierta, setAbierta] = useState(false);
  const [valores, setValores] = useState(() => estiloInicial(estilo));
  const definido = estilo.actual !== null && estilo.actual.amount > 0;

  const guardar = () => {
    const r = montoDelEstilo(valores.monto);
    if (!r.ok) return avisar(r.error, "mal");
    iniciar(async () => {
      const res = await setDesiredLifestyleAction(r.monto, valores.moneda);
      avisar(
        res.ok ? "Estilo de vida guardado" : (res.message ?? "No se pudo guardar. Probá de nuevo."),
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
        {definido ? "Estilo de vida" : "Definir estilo de vida"}
      </button>
      <HojaV2
        abierta={abierta}
        titulo={definido ? "Editar estilo de vida" : "Tu estilo de vida"}
        alCerrar={() => setAbierta(false)}
      >
        <span className="mk-note">
          El gasto mensual de la vida que querés vivir: lo esencial más lo que la hace rica (viajes,
          hobbies, generosidad). Con él calculamos tu número de libertad.
        </span>
        <label className="mk-fld">
          Gasto mensual deseado ({valores.moneda})
          <input
            inputMode="decimal"
            autoComplete="off"
            value={valores.monto}
            onChange={(e) => setValores((v) => ({ ...v, monto: e.target.value }))}
          />
        </label>
        <div className="mk-r" style={{ flexWrap: "wrap" }} role="group" aria-label="Moneda">
          {MONEDAS_DEL_ESTILO.map((m) => (
            <button
              type="button"
              key={m}
              className={m === valores.moneda ? "mk-pl mk-on" : "mk-pl"}
              aria-pressed={m === valores.moneda}
              onClick={() => setValores((v) => ({ ...v, moneda: m }))}
            >
              {m}
            </button>
          ))}
        </div>
        <button type="button" className="mk-btn" disabled={pendiente} onClick={guardar}>
          Guardar
        </button>
      </HojaV2>
      {aviso}
    </>
  );
}
