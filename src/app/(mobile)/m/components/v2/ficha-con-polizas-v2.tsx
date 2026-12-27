"use client";

import { useRouter } from "next/navigation";
import { sinRepetir } from "@/lib/alta-sin-repetir";
import { useState, useTransition, type CSSProperties, type ReactNode } from "react";

// Ruta directa y no el barrel: componente de cliente, y el barrel re-exporta servicios.
import { payPolicyPremiumAction } from "@/modules/wealth/api/actions";

import { cargaDeLaPrima, primaInicial, type PolizaPagable } from "../../lib/prima-de-poliza";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

/**
 * La ficha de un riesgo cubierto por pólizas que se toca: el mismo contenido del mockup y, al
 * tocarla, su hoja para anotar el pago de la prima de una de sus pólizas con
 * `payPolicyPremiumAction`, en la moneda de la póliza (queda como gasto vinculado). Editar o
 * borrar una póliza sigue en «Administrar pólizas».
 */
export function FichaConPolizasV2({
  nombre,
  estilo,
  estado,
  polizas,
  hoyISO,
  children,
}: {
  nombre: string;
  estilo: CSSProperties;
  estado: string;
  polizas: PolizaPagable[];
  hoyISO: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const [pendiente, iniciar] = useTransition();
  const [abierta, setAbierta] = useState(false);
  const [elegida, setElegida] = useState(polizas[0]!.id);
  const poliza = polizas.find((p) => p.id === elegida) ?? polizas[0]!;
  const [monto, setMonto] = useState(() => primaInicial(poliza));
  const [fecha, setFecha] = useState(hoyISO);

  const elegir = (p: PolizaPagable) => {
    setElegida(p.id);
    setMonto(primaInicial(p));
  };
  const registrar = () => {
    const r = cargaDeLaPrima(poliza, monto, fecha, hoyISO);
    if (!r.ok) return avisar(r.error, "mal");
    iniciar(async () => {
      const res = await sinRepetir(payPolicyPremiumAction, r.carga);
      avisar(
        res.ok ? "Prima registrada" : (res.message ?? "No se pudo guardar. Probá de nuevo."),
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
        className="mk-k mkv-tocable"
        style={estilo}
        data-riesgo={estado}
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
      >
        {children}
      </button>
      <HojaV2 abierta={abierta} titulo={`Prima · ${nombre}`} alCerrar={() => setAbierta(false)}>
        {polizas.length > 1 ? (
          <div className="mk-r" style={{ flexWrap: "wrap" }} role="group" aria-label="Póliza">
            {polizas.map((p) => (
              <button
                type="button"
                key={p.id}
                className={p.id === poliza.id ? "mk-pl mk-on" : "mk-pl"}
                aria-pressed={p.id === poliza.id}
                onClick={() => elegir(p)}
              >
                {p.nombre}
              </button>
            ))}
          </div>
        ) : null}
        <span className="mk-note">
          {poliza.nombre}: se registra como gasto vinculado, en {poliza.moneda}.
        </span>
        <label className="mk-fld">
          Monto de la prima ({poliza.moneda})
          <input
            inputMode="decimal"
            autoComplete="off"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
          />
        </label>
        <label className="mk-fld">
          Fecha del pago
          <input
            type="date"
            max={hoyISO}
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
          />
        </label>
        <button type="button" className="mk-btn" disabled={pendiente} onClick={registrar}>
          Registrar prima
        </button>
      </HojaV2>
      {aviso}
    </>
  );
}
