"use client";

import { useRouter } from "next/navigation";
import { sinRepetir } from "@/lib/alta-sin-repetir";
import { useState, useTransition, type ReactNode } from "react";

// Ruta directa y no el barrel: componente de cliente, y el barrel re-exporta servicios.
import {
  deleteIncomeSourceAction,
  receivePartialIncomeAction,
  updateIncomeSourceAction,
} from "@/modules/financial-base/api/v2-actions";
import { diaDePagoEnabled } from "@/lib/flags";
import { formatMoney } from "@/lib/format";

import {
  cambiosIniciales,
  cargaDeLaFuente,
  cargaDeLoRecibido,
  fuenteCambio,
  recibidoSugerido,
  type CambiosDeFuente,
  type FuenteEditable,
} from "../../lib/gestion-de-fuente";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

type Modo = "recibido" | "editar";

/**
 * Un renglón de fuente de Flujo · Ingresos que se toca: el mismo renglón del mockup (`children`)
 * y, al tocarlo, su hoja para anotar lo recibido (`receivePartialIncomeAction`, precargado con lo
 * que falta) o corregir su nombre y lo esperado (`updateIncomeSourceAction`), en la moneda de la
 * fuente. Borrarla también, con la confirmación en la misma hoja (ola 2 del doc 24, aprobada por
 * Memo el 1-ene). Cambiar su frecuencia sigue en la pantalla de siempre.
 */
export function FuenteV2({
  fuente,
  hoyISO,
  children,
}: {
  fuente: FuenteEditable;
  hoyISO: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const [pendiente, iniciar] = useTransition();
  const [abierta, setAbierta] = useState(false);
  const [modo, setModo] = useState<Modo>("recibido");
  const [borrando, setBorrando] = useState(false);
  const borrar = () =>
    iniciar(async () => {
      const res = await deleteIncomeSourceAction(fuente.id);
      avisar(
        res.ok ? "Fuente eliminada" : (res.message ?? "No se pudo eliminar. Probá de nuevo."),
        res.ok ? "bien" : "mal",
      );
      if (res.ok) {
        setAbierta(false);
        setBorrando(false);
        router.refresh();
      }
    });
  const [monto, setMonto] = useState(() => recibidoSugerido(fuente));
  const [fecha, setFecha] = useState(hoyISO);
  const [cambios, setCambios] = useState<CambiosDeFuente>(() => cambiosIniciales(fuente));
  const fmt = (n: number) => formatMoney(n, fuente.currency, 0);
  const recibiendo = modo === "recibido";

  const guardar = (
    fn: () => Promise<{ ok: boolean; message?: string; fueraDeFase?: boolean }>,
    exito: string,
    alGuardar?: () => void,
  ) =>
    iniciar(async () => {
      const res = await fn();
      avisar(
        res.ok
          ? res.fueraDeFase
            ? `${exito}. Revisá la línea de este mes en «Frecuencia y copiar del mes».`
            : exito
          : (res.message ?? "No se pudo guardar. Probá de nuevo."),
        res.ok ? "bien" : "mal",
      );
      if (res.ok) {
        setAbierta(false);
        alGuardar?.();
        router.refresh();
      }
    });

  const confirmar = () => {
    if (recibiendo) {
      const r = cargaDeLoRecibido(fuente, monto, fecha, hoyISO);
      if (!r.ok) return avisar(r.error, "mal");
      return guardar(
        () => sinRepetir(receivePartialIncomeAction, r.carga),
        "Ingreso registrado",
        // Día de pago (H-08): lo escucha la tarjeta de repartir, que se carga aparte.
        () => {
          if (!diaDePagoEnabled()) return;
          const { amount: monto, date } = r.carga;
          const detail = { nombre: fuente.name, monto, moneda: fuente.currency, fecha: date };
          window.dispatchEvent(new CustomEvent("ca:ingreso-anotado", { detail }));
        },
      );
    }
    const r = cargaDeLaFuente(fuente, cambios);
    if (!r.ok) return avisar(r.error, "mal");
    return guardar(() => updateIncomeSourceAction(fuente.id, r.carga), "Fuente actualizada");
  };

  return (
    <>
      <button
        type="button"
        className="mk-row mkv-renglon-tocable"
        aria-haspopup="dialog"
        data-fuente={fuente.id}
        onClick={() => setAbierta(true)}
      >
        {children}
      </button>
      <HojaV2
        abierta={abierta}
        titulo={fuente.name}
        alCerrar={() => {
          setAbierta(false);
          setBorrando(false);
        }}
      >
        <span className="mk-note">
          Recibido {fmt(fuente.recibido)} de {fmt(fuente.amount)} este mes.
        </span>
        <div className="mk-r" role="group" aria-label="Qué hacer con la fuente">
          <button
            type="button"
            className={recibiendo ? "mk-pl mk-on" : "mk-pl"}
            aria-pressed={recibiendo}
            onClick={() => setModo("recibido")}
          >
            Anotar lo recibido
          </button>
          <button
            type="button"
            className={!recibiendo ? "mk-pl mk-on" : "mk-pl"}
            aria-pressed={!recibiendo}
            onClick={() => setModo("editar")}
          >
            Editar
          </button>
        </div>
        {recibiendo ? (
          <>
            <label className="mk-fld">
              Cuánto recibiste ({fuente.currency})
              <input
                inputMode="decimal"
                autoComplete="off"
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
              />
            </label>
            <label className="mk-fld">
              Fecha
              <input
                type="date"
                max={hoyISO}
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
              />
            </label>
          </>
        ) : (
          <>
            <label className="mk-fld">
              Nombre
              <input
                maxLength={120}
                value={cambios.nombre}
                onChange={(e) => setCambios((c) => ({ ...c, nombre: e.target.value }))}
              />
            </label>
            <label className="mk-fld">
              Esperado este mes ({fuente.currency})
              <input
                inputMode="decimal"
                autoComplete="off"
                value={cambios.esperado}
                onChange={(e) => setCambios((c) => ({ ...c, esperado: e.target.value }))}
              />
            </label>
            <span className="mk-note">
              La frecuencia y la fecha de cobro se cambian en «Frecuencia y copiar del mes».
            </span>
          </>
        )}
        <button
          type="button"
          className="mk-btn"
          disabled={pendiente || (!recibiendo && !fuenteCambio(fuente, cambios))}
          onClick={confirmar}
        >
          {recibiendo ? "Registrar ingreso" : "Guardar cambios"}
        </button>

        {borrando ? (
          <div className="mk-card" style={{ gap: 10 }} data-borrar-fuente>
            <b>¿Eliminar «{fuente.name}»?</b>
            <span className="mk-sub">
              Se elimina la fuente. Los movimientos ya recibidos no se borran.
            </span>
            <div className="mk-g2">
              <button type="button" className="mk-btn mk-sec" onClick={() => setBorrando(false)}>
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
          </div>
        ) : (
          <div className="mk-rows">
            <button type="button" className="mk-row" onClick={() => setBorrando(true)}>
              <span className="mk-t">
                <b className="mk-tn">Eliminar fuente</b>
              </span>
            </button>
          </div>
        )}
      </HojaV2>
      {aviso}
    </>
  );
}
