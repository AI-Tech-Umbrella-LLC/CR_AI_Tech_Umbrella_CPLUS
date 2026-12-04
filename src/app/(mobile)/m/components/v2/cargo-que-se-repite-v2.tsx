"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  quitarRecurrenteSumadoAction,
  sumarCargoRepetidoAction,
} from "@/modules/financial-base/api/v2-actions";

import type { CargoQueSeRepiteV2 as Cargo } from "../../lib/cargo-que-se-repite-v2";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

/**
 * «Un cargo se repite · Sumar»: la última tarjeta del mockup `Flujo-Recurrentes.dc.html`, con su
 * marcado y sus clases. «Sumar» lo deja entre los recurrentes del mes (lo comprometido sube por
 * ese monto y el libre para gastar baja por él hasta que el cargo llega).
 *
 * Lo que el mockup no dibuja y hace falta: deshacer. Si ya se sumó alguno, una píldora abre la
 * lista de lo sumado, y cada uno se puede quitar.
 */
export function CargoQueSeRepiteV2({
  cargo,
  sumados,
}: {
  cargo: Cargo | null;
  sumados: { id: string; nombre: string; detalle: string }[];
}) {
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const [pendiente, iniciar] = useTransition();
  const [abierta, setAbierta] = useState(false);

  const hacer = (fn: () => Promise<{ ok: boolean; message?: string }>, exito: string) =>
    iniciar(async () => {
      try {
        const res = await fn();
        if (!res.ok) return avisar(res.message ?? "No se pudo guardar", "mal");
        avisar(exito);
        router.refresh();
      } catch {
        avisar("No se pudo guardar", "mal");
      }
    });

  if (!cargo && sumados.length === 0) return aviso;

  return (
    <>
      {cargo ? (
        <div
          className="mk-card"
          style={{ flexDirection: "row", alignItems: "center", padding: "12px 14px" }}
          data-cargo-que-se-repite
        >
          <span className="mk-bub mk-info">
            <svg className="mk-ic" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 9a8 8 0 0 1 14-3l2 2M20 15a8 8 0 0 1-14 3l-2-2M20 4v4h-4M4 20v-4h4" />
            </svg>
          </span>
          <span className="mk-col mk-gr1" style={{ gap: 2, minWidth: 0 }}>
            <b style={{ fontSize: 14.5 }}>{cargo.titulo}</b>
            <span className="mk-note">{cargo.nota}</span>
          </span>
          <button
            type="button"
            className="mk-pl mk-go"
            aria-label={cargo.etiqueta}
            disabled={pendiente}
            onClick={() =>
              hacer(() => sumarCargoRepetidoAction(cargo.clave), "Sumado a tus recurrentes")
            }
          >
            Sumar
          </button>
        </div>
      ) : null}

      {sumados.length > 0 ? (
        <div className="mk-r" style={{ justifyContent: "center" }}>
          <button
            type="button"
            className="mk-pl"
            aria-haspopup="dialog"
            onClick={() => setAbierta(true)}
          >
            Cargos que sumaste
          </button>
        </div>
      ) : null}

      <HojaV2 abierta={abierta} titulo="Cargos que sumaste" alCerrar={() => setAbierta(false)}>
        <div className="mk-rows">
          {sumados.map((s) => (
            <div className="mk-row" key={s.id}>
              <div className="mk-t">
                <b>{s.nombre}</b>
                <span>{s.detalle}</span>
              </div>
              <button
                type="button"
                className="mk-pl"
                aria-label={`Quitar ${s.nombre} de tus recurrentes`}
                disabled={pendiente}
                onClick={() => {
                  if (sumados.length === 1) setAbierta(false);
                  hacer(() => quitarRecurrenteSumadoAction(s.id), "Quitado de tus recurrentes");
                }}
              >
                Quitar
              </button>
            </div>
          ))}
        </div>
        <p className="mk-note">Deja de contar desde este mes. Lo que ya pasó queda como fue.</p>
      </HojaV2>

      {aviso}
    </>
  );
}
