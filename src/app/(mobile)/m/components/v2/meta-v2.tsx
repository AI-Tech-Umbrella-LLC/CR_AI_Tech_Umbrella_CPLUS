"use client";

import { useRouter } from "next/navigation";
import { sinRepetir } from "@/lib/alta-sin-repetir";
import { useEffect, useState, useTransition } from "react";

// Rutas directas y no los barrels: componente de cliente, y los barrels re-exportan servicios.
import {
  addGoalContributionAction,
  editGoalAction,
  getPagoContextAction,
  removeGoalAction,
  withdrawGoalAction,
} from "@/modules/control/api/actions";
import { montoSugerido, textoAvanceMes } from "@/modules/control/engine/pago-vinculado";
import { formatMoney } from "@/lib/format";

import {
  cambiosIniciales,
  cargaDeLaEdicionDeMeta,
  cargaDelAporte,
  cargaDelRetiro,
  metaCambio,
  type CambiosDeMeta,
  type MetaGestionable,
} from "../../lib/gestion-de-meta";
import type { TarjetaDeMeta } from "../../lib/planes-metas-v2";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

type Modo = "aportar" | "retirar" | "editar";
const MODOS: { id: Modo; texto: string }[] = [
  { id: "aportar", texto: "Aportar" },
  { id: "retirar", texto: "Retirar" },
  { id: "editar", texto: "Editar" },
];

/**
 * Una meta de Planes · Metas: la tarjeta del mockup (anillo, nombre, «₡510.000 de ₡600.000» y la
 * nota) y, al tocarla, su hoja: aportarle, retirarle o corregirla, con las acciones de siempre y
 * en la moneda propia de la meta. Borrarla también, con la confirmación en la misma hoja (ola 2
 * del doc 24, aprobada por Memo el 1-ene).
 */
export function MetaV2({
  tarjeta,
  meta,
  hoyISO,
}: {
  tarjeta: TarjetaDeMeta;
  meta: MetaGestionable;
  hoyISO: string;
}) {
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const [pendiente, iniciar] = useTransition();
  const [abierta, setAbierta] = useState(false);
  const [modo, setModo] = useState<Modo>("aportar");
  const [borrando, setBorrando] = useState(false);
  const fmt = (n: number) => formatMoney(n, meta.currency, 0);

  const [aporte, setAporte] = useState("");
  const [avance, setAvance] = useState<string | null>(null);
  const [retiro, setRetiro] = useState("");
  const [nota, setNota] = useState("");
  const [fecha, setFecha] = useState(hoyISO);
  const [cambios, setCambios] = useState<CambiosDeMeta>(() => cambiosIniciales(meta));

  // Lo que falta del aporte del mes, como en la web: el contexto se pide en la moneda de la meta.
  useEffect(() => {
    if (!abierta) return;
    let vivo = true;
    void getPagoContextAction("meta", meta.id).then((c) => {
      if (!vivo || !c) return;
      setAvance(textoAvanceMes(c, formatMoney));
      const sugerido = montoSugerido(c);
      setAporte((a) => (a === "" && sugerido > 0 ? String(sugerido) : a));
    });
    return () => {
      vivo = false;
    };
  }, [abierta, meta.id]);

  const guardar = (fn: () => Promise<{ ok: boolean; message?: string }>, exito: string) =>
    iniciar(async () => {
      const res = await fn();
      avisar(
        res.ok ? exito : (res.message ?? "No se pudo guardar. Probá de nuevo."),
        res.ok ? "bien" : "mal",
      );
      if (res.ok) {
        setAbierta(false);
        setAporte("");
        setRetiro("");
        setNota("");
        router.refresh();
      }
    });

  const borrar = () =>
    iniciar(async () => {
      const res = await removeGoalAction(meta.id);
      avisar(
        res.ok ? "Meta eliminada" : (res.message ?? "No se pudo eliminar. Probá de nuevo."),
        res.ok ? "bien" : "mal",
      );
      if (res.ok) {
        setAbierta(false);
        setBorrando(false);
        router.refresh();
      }
    });

  const confirmar = () => {
    if (modo === "aportar") {
      const r = cargaDelAporte(meta, aporte, fecha, hoyISO);
      if (!r.ok) return avisar(r.error, "mal");
      return guardar(() => sinRepetir(addGoalContributionAction, r.carga), "Aporte registrado");
    }
    if (modo === "retirar") {
      const r = cargaDelRetiro(meta, retiro, fecha, nota, hoyISO);
      if (!r.ok) return avisar(r.error, "mal");
      return guardar(() => withdrawGoalAction(r.carga), "Retiro registrado");
    }
    const r = cargaDeLaEdicionDeMeta(meta, cambios);
    if (!r.ok) return avisar(r.error, "mal");
    return guardar(() => editGoalAction(meta.id, r.carga), "Meta actualizada");
  };

  const poner = (campo: keyof CambiosDeMeta, valor: string) =>
    setCambios((c) => ({ ...c, [campo]: valor }));
  const sinCambios = modo === "editar" && !metaCambio(meta, cambios);
  const etiqueta =
    modo === "aportar" ? "Registrar aporte" : modo === "retirar" ? "Retirar" : "Guardar cambios";

  return (
    <>
      <button
        type="button"
        className="mk-card mkv-tocable"
        style={{ flexDirection: "row", alignItems: "center", padding: "12px 14px" }}
        data-meta={tarjeta.id}
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
      >
        <span style={{ position: "relative", width: 56, height: 56, flex: "none" }}>
          <svg className="mk-ring" width="56" height="56" viewBox="0 0 36 36" aria-hidden="true">
            <circle className="mk-rg" cx="18" cy="18" r="15.915" />
            {tarjeta.avance !== null && tarjeta.avance > 0 ? (
              <circle
                className="mk-rf"
                cx="18"
                cy="18"
                r="15.915"
                style={{
                  strokeDasharray: `${tarjeta.avance} 100`,
                  stroke: tarjeta.color ?? undefined,
                }}
              />
            ) : null}
          </svg>
          <span
            className="mk-num"
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              fontSize: 13,
            }}
          >
            {tarjeta.avance === null ? "—" : `${tarjeta.avance}%`}
          </span>
        </span>
        <span className="mk-col mk-gr1" style={{ gap: 2 }}>
          <b>{tarjeta.nombre}</b>
          <span className="mk-sub">{tarjeta.detalle}</span>
          <span className="mk-note">{tarjeta.nota}</span>
        </span>
      </button>

      <HojaV2
        abierta={abierta}
        titulo={meta.name}
        alCerrar={() => {
          setAbierta(false);
          setBorrando(false);
        }}
      >
        <span className="mk-note" data-ahorrado>
          Ahorrado: {fmt(meta.currentAmount)}
          {meta.kind !== "sobre" && meta.targetAmount > 0 ? ` de ${fmt(meta.targetAmount)}` : ""}
          {avance ? ` · ${avance}` : ""}
        </span>
        <div className="mk-r" role="group" aria-label="Qué hacer con la meta">
          {MODOS.map((m) => (
            <button
              type="button"
              key={m.id}
              className={m.id === modo ? "mk-pl mk-on" : "mk-pl"}
              aria-pressed={m.id === modo}
              onClick={() => setModo(m.id)}
            >
              {m.texto}
            </button>
          ))}
        </div>

        {modo === "editar" ? (
          <div className="mk-col" style={{ gap: 12 }} data-editar-meta>
            <label className="mk-fld">
              Nombre
              <input
                maxLength={120}
                value={cambios.nombre}
                onChange={(e) => poner("nombre", e.target.value)}
              />
            </label>
            {meta.kind !== "sobre" ? (
              <label className="mk-fld">
                Monto de la meta ({meta.currency})
                <input
                  inputMode="decimal"
                  autoComplete="off"
                  value={cambios.objetivo}
                  onChange={(e) => poner("objetivo", e.target.value)}
                />
              </label>
            ) : null}
            <label className="mk-fld">
              Aporte mensual ({meta.currency})
              <input
                inputMode="decimal"
                autoComplete="off"
                value={cambios.aporte}
                onChange={(e) => poner("aporte", e.target.value)}
              />
            </label>
            {meta.kind !== "sobre" ? (
              <label className="mk-fld">
                Fecha de la meta
                <input
                  type="date"
                  value={cambios.fecha}
                  onChange={(e) => poner("fecha", e.target.value)}
                />
              </label>
            ) : null}
          </div>
        ) : (
          <div className="mk-col" style={{ gap: 12 }} data-movimiento-de-meta={modo}>
            <label className="mk-fld">
              {modo === "aportar" ? "Cuánto aportás" : "Cuánto retirás"} ({meta.currency})
              <input
                inputMode="decimal"
                autoComplete="off"
                value={modo === "aportar" ? aporte : retiro}
                onChange={(e) => (modo === "aportar" ? setAporte : setRetiro)(e.target.value)}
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
            {modo === "retirar" ? (
              <label className="mk-fld">
                Para qué (opcional)
                <input maxLength={280} value={nota} onChange={(e) => setNota(e.target.value)} />
              </label>
            ) : null}
          </div>
        )}

        <button
          type="button"
          className="mk-btn"
          disabled={pendiente || sinCambios}
          onClick={confirmar}
        >
          {etiqueta}
        </button>

        {borrando ? (
          <div className="mk-card" style={{ gap: 10 }} data-borrar-meta>
            <b>¿Eliminar «{meta.name}»?</b>
            <span className="mk-sub">
              {meta.currentAmount > 0
                ? `Tiene ${fmt(meta.currentAmount)} en aportes acumulados: se pierde ese historial. No se puede deshacer.`
                : "No se puede deshacer."}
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
                <b className="mk-tn">Eliminar meta</b>
              </span>
            </button>
          </div>
        )}
      </HojaV2>
      {aviso}
    </>
  );
}
