"use client";

import { useRouter } from "next/navigation";
import { sinRepetir } from "@/lib/alta-sin-repetir";
import { useState, useTransition } from "react";

// Ruta directa y no el barrel: componente de cliente, y el barrel re-exporta servicios.
import {
  editDebtAction,
  removeDebtAction,
  reportPaymentAction,
} from "@/modules/control/api/actions";
import { formatMoney } from "@/lib/format";

import {
  cargaDelPago,
  pagoInicial,
  type DatosDelPago,
  type DeudaPagable,
} from "../../lib/pago-de-deuda";
import type { PlanesDeudasV2 } from "../../lib/planes-deudas-v2";
import { DebtForm, type DebtValues } from "../../(app)/deudas/debt-form";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

type Fila = PlanesDeudasV2["deudas"][number];

const TIPOS = [
  { id: "ordinario", texto: "Cuota" },
  { id: "extraordinario", texto: "Abono a capital" },
] as const;
const MODOS = [
  { id: "tiempo", texto: "Reducir plazo" },
  { id: "cuota", texto: "Reducir cuota" },
] as const;

/**
 * Una deuda de Planes · Deudas: el renglón del mockup (nombre, saldo, barra de lo pagado, orden y
 * detalle) y, al tocarlo, su hoja para anotarle un pago con `reportPaymentAction`: la cuota con un
 * extra opcional a capital, o un abono directo a capital, en la moneda propia de la deuda.
 * En la misma hoja se edita o se borra (ola 2 del doc 24, aprobada por Memo el 1-ene). Los pagos
 * anteriores y la calculadora siguen en la pantalla de siempre.
 */
export function DeudaV2({
  fila,
  deuda,
  hoyISO,
  editable,
}: {
  fila: Fila;
  deuda: DeudaPagable;
  hoyISO: string;
  /** La deuda como valores del formulario, para editarla; sin esto la hoja solo anota pagos. */
  editable?: DebtValues;
}) {
  const [modo, setModo] = useState<"pago" | "editar" | "borrar">("pago");
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const [pendiente, iniciar] = useTransition();
  const [abierta, setAbierta] = useState(false);
  const [pago, setPago] = useState<DatosDelPago>(() => pagoInicial(deuda, hoyISO));
  const poner = <K extends keyof DatosDelPago>(k: K, v: DatosDelPago[K]) =>
    setPago((p) => ({ ...p, [k]: v }));
  const abono = pago.tipo === "extraordinario";
  const conExtra = !abono && pago.extra.trim() !== "" && pago.extra.trim() !== "0";

  const cerrar = () => {
    setAbierta(false);
    setModo("pago");
  };
  const borrar = () =>
    iniciar(async () => {
      const res = await removeDebtAction(deuda.id);
      avisar(
        res.ok ? "Deuda eliminada" : (res.message ?? "No se pudo eliminar. Probá de nuevo."),
        res.ok ? "bien" : "mal",
      );
      if (res.ok) {
        cerrar();
        router.refresh();
      }
    });

  const registrar = () => {
    const r = cargaDelPago(deuda, pago, hoyISO);
    if (!r.ok) return avisar(r.error, "mal");
    iniciar(async () => {
      const res = await sinRepetir(reportPaymentAction, r.carga);
      avisar(
        res.ok ? "Pago registrado" : (res.message ?? "No se pudo guardar. Probá de nuevo."),
        res.ok ? "bien" : "mal",
      );
      if (res.ok) {
        setAbierta(false);
        setPago(pagoInicial(deuda, hoyISO));
        router.refresh();
      }
    });
  };

  return (
    <>
      <button
        type="button"
        className="mk-col mkv-fila-tocable"
        style={{ gap: 8 }}
        data-deuda={fila.id}
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
      >
        <span className="mk-r mk-sp">
          <b>{fila.nombre}</b>
          <span className="mk-num">{fila.saldo}</span>
        </span>
        {fila.pagado !== null ? (
          <span
            className="mk-bar"
            role="img"
            aria-label={`${fila.pagado} % pagado de ${fila.nombre}`}
          >
            <i style={{ width: `${fila.pagado}%`, background: fila.color }} />
          </span>
        ) : null}
        <span className="mk-r mk-sp mk-note">
          <span className={fila.primera ? "mk-chip mk-neg" : "mk-chip mk-neu"}>{fila.orden}</span>
          <span>{fila.detalle}</span>
        </span>
      </button>

      <HojaV2
        abierta={abierta}
        titulo={
          modo === "editar"
            ? `Editar ${deuda.nombre}`
            : modo === "borrar"
              ? `Eliminar ${deuda.nombre}`
              : `Pago de ${deuda.nombre}`
        }
        alCerrar={cerrar}
      >
        {modo === "editar" && editable ? (
          <div className="mkv-hoja-form">
            <DebtForm
              compacto
              initial={editable}
              action={(v: DebtValues) => editDebtAction(deuda.id, v)}
              submitLabel="Guardar cambios"
              successMessage="Deuda actualizada"
              onSuccess={() => {
                cerrar();
                router.refresh();
              }}
            />
            <button type="button" className="mk-btn mk-sec" onClick={() => setModo("pago")}>
              Volver
            </button>
          </div>
        ) : modo === "borrar" ? (
          <>
            <p className="mk-sub">
              Se borra la deuda. Los pagos que ya anotaste quedan en tus movimientos. No se puede
              deshacer.
            </p>
            <div className="mk-g2">
              <button type="button" className="mk-btn mk-sec" onClick={() => setModo("pago")}>
                Cancelar
              </button>
              <button
                type="button"
                className="mk-btn mkv-borrar"
                disabled={pendiente}
                onClick={borrar}
              >
                Eliminar
              </button>
            </div>
          </>
        ) : (
          <>
            <span className="mk-note">Se registra en {deuda.moneda}, la moneda de esta deuda.</span>
            <div className="mk-r" role="group" aria-label="Tipo de pago">
              {TIPOS.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  className={t.id === pago.tipo ? "mk-pl mk-on" : "mk-pl"}
                  aria-pressed={t.id === pago.tipo}
                  onClick={() => poner("tipo", t.id)}
                >
                  {t.texto}
                </button>
              ))}
            </div>
            <label className="mk-fld">
              {abono ? "Monto del abono a capital" : "Monto de la cuota"} ({deuda.moneda})
              <input
                inputMode="decimal"
                autoComplete="off"
                value={pago.monto}
                onChange={(e) => poner("monto", e.target.value)}
              />
            </label>
            {!abono ? (
              <label className="mk-fld">
                Pago extra a capital (opcional)
                <input
                  inputMode="decimal"
                  autoComplete="off"
                  value={pago.extra}
                  onChange={(e) => poner("extra", e.target.value)}
                />
              </label>
            ) : null}
            {conExtra ? (
              <div className="mk-col" style={{ gap: 6 }}>
                <span className="mk-ey">¿Qué reduce el pago extra?</span>
                <div className="mk-r">
                  {MODOS.map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      className={m.id === pago.modo ? "mk-pl mk-on" : "mk-pl"}
                      aria-pressed={m.id === pago.modo}
                      onClick={() => poner("modo", m.id)}
                    >
                      {m.texto}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <label className="mk-fld">
              Fecha
              <input
                type="date"
                max={hoyISO}
                value={pago.fecha}
                onChange={(e) => poner("fecha", e.target.value)}
              />
            </label>
            <span className="mk-note">
              {abono
                ? "Abono directo a capital: reduce el saldo sin pagar intereses y no cuenta como la cuota del mes."
                : deuda.cuota > 0
                  ? `Cuota sugerida: ${formatMoney(deuda.cuota, deuda.moneda)}`
                  : "Esta deuda no tiene cuota registrada."}
            </span>
            <button type="button" className="mk-btn" disabled={pendiente} onClick={registrar}>
              Registrar pago
            </button>
            {editable ? (
              <div className="mk-rows" data-acciones-de-deuda>
                <button type="button" className="mk-row" onClick={() => setModo("editar")}>
                  <span className="mk-t">
                    <b>Editar deuda</b>
                  </span>
                </button>
                <button type="button" className="mk-row" onClick={() => setModo("borrar")}>
                  <span className="mk-t">
                    <b className="mk-tn">Eliminar deuda</b>
                  </span>
                </button>
              </div>
            ) : null}
          </>
        )}
      </HojaV2>
      {aviso}
    </>
  );
}
