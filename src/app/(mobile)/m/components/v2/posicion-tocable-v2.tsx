"use client";

import { useRouter } from "next/navigation";
import { sinRepetir } from "@/lib/alta-sin-repetir";
import { useState, useTransition } from "react";

// Ruta directa y no el barrel: componente de cliente, y el barrel re-exporta servicios.
import { contributeToHoldingAction } from "@/modules/wealth/api/actions";

import {
  aporteInicial,
  cargaDelAporteAPosicion,
  type DatosDelAporte,
  type PosicionAportable,
} from "../../lib/aporte-a-posicion";
import type { PosicionV2 } from "../../lib/patrimonio-inversiones-v2";
import { HojaV2, useAvisoV2 } from "./hoja-v2";
import { PrecioConHoraV2 } from "./posicion-v2";

const CLASE_DE_RENDIMIENTO = { pos: "mk-tp", neg: "mk-tn", neutro: undefined } as const;

/**
 * Un renglón de «En qué está» que se toca: el mismo renglón del mockup (punto, nombre, clase y
 * peso, lo que vale y lo que rinde) y, al tocarlo, su hoja para aportarle con
 * `contributeToHoldingAction`, en la moneda propia de la posición. Una cotizada lleva el precio
 * por unidad, precargado con su costo promedio. Vender, los dividendos, las alertas y editarla
 * siguen en «Administrar inversiones».
 */
export function PosicionTocableV2({
  posicion: p,
  aportable,
  hoyISO,
}: {
  posicion: PosicionV2;
  aportable: PosicionAportable;
  hoyISO: string;
}) {
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const [pendiente, iniciar] = useTransition();
  const [abierta, setAbierta] = useState(false);
  const [datos, setDatos] = useState<DatosDelAporte>(() => aporteInicial(aportable, hoyISO));
  const poner = (k: keyof DatosDelAporte, v: string) => setDatos((d) => ({ ...d, [k]: v }));

  const aportar = () => {
    const r = cargaDelAporteAPosicion(aportable, datos, hoyISO);
    if (!r.ok) return avisar(r.error, "mal");
    iniciar(async () => {
      const res = await sinRepetir(contributeToHoldingAction, r.carga);
      avisar(
        res.ok ? "Aporte registrado" : (res.message ?? "No se pudo guardar. Probá de nuevo."),
        res.ok ? "bien" : "mal",
      );
      if (res.ok) {
        setAbierta(false);
        setDatos(aporteInicial(aportable, hoyISO));
        router.refresh();
      }
    });
  };

  return (
    <>
      <button
        type="button"
        className="mk-row mkv-renglon-tocable"
        data-posicion
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
      >
        <i className="mk-dt" style={{ background: p.color }} />
        <span className="mk-t">
          <b>{p.nombre}</b>
          <span>{p.detalle}</span>
        </span>
        <span className="mk-a">
          {p.monto}
          {p.rendimiento ? (
            <span className={CLASE_DE_RENDIMIENTO[p.rendimiento.tono]}>{p.rendimiento.texto}</span>
          ) : null}
          <PrecioConHoraV2 texto={p.precioConHora} />
        </span>
      </button>

      <HojaV2
        abierta={abierta}
        titulo={`Aportar a ${aportable.nombre}`}
        alCerrar={() => setAbierta(false)}
      >
        <span className="mk-note">
          {aportable.cotizada
            ? `Comprás más: se promedia tu costo y el aporte se registra en ${aportable.moneda}.`
            : `El valor sube por el importe aportado, en ${aportable.moneda}.`}
        </span>
        <label className="mk-fld">
          Importe aportado ({aportable.moneda})
          <input
            inputMode="decimal"
            autoComplete="off"
            value={datos.monto}
            onChange={(e) => poner("monto", e.target.value)}
          />
        </label>
        {aportable.cotizada ? (
          <label className="mk-fld">
            Precio por unidad ({aportable.moneda})
            <input
              inputMode="decimal"
              autoComplete="off"
              value={datos.precio}
              onChange={(e) => poner("precio", e.target.value)}
            />
          </label>
        ) : null}
        <label className="mk-fld">
          Fecha del aporte
          <input
            type="date"
            max={hoyISO}
            value={datos.fecha}
            onChange={(e) => poner("fecha", e.target.value)}
          />
        </label>
        <button type="button" className="mk-btn" disabled={pendiente} onClick={aportar}>
          Registrar aporte
        </button>
      </HojaV2>
      {aviso}
    </>
  );
}
