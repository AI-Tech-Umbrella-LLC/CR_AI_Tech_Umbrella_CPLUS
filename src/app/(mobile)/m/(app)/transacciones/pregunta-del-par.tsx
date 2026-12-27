"use client";

import { formatDayMonthTiny } from "@/lib/format";
import {
  mergeIngestProposalAction,
  sonDosPagosAction,
  unirAvisoConPagoAction,
  type MontoResult,
} from "@/modules/financial-base/api/v2-actions";
import {
  PreguntaDeApplePay,
  unidoConApplePay,
  volverALaFila,
} from "@/modules/financial-base/components/v2/pregunta-apple-pay";
import { importeExacto } from "@/modules/financial-base/engine/por-revisar";
import type { DuplicateHint } from "@/modules/financial-base/services/reconcile-service";

const SM_BTN: React.CSSProperties = { padding: "7px 11px", fontSize: 12.5 };

/** «Sí, es el mismo»: con un gasto que ya está, o con el pago de Apple Pay por el que se preguntó. */
function unir(id: string, con: DuplicateHint) {
  return con.duda
    ? unirAvisoConPagoAction(id, con.duda.pagoId, con.duda.estado)
    : mergeIngestProposalAction(id, con.transactionId);
}

/**
 * La pregunta de una fila de «Por revisar»: si es el mismo movimiento que otro ya registrado, o que un
 * pago de Apple Pay. Las acciones las corre la bandeja (mismo ocultado, avisos y refresco).
 */
export function PreguntaDelPar({
  id,
  con,
  pending,
  run,
  onContestada,
}: {
  id: string;
  con: DuplicateHint;
  pending: boolean;
  run: (fn: () => Promise<MontoResult>, okMsg: string, hideId?: string, errorMsg?: string) => void;
  /** Dijo que no es el mismo: la pregunta se va. */
  onContestada: () => void;
}) {
  const noEsElMismo = (boton: HTMLElement) => {
    const listo = () => {
      volverALaFila(boton);
      onContestada();
    };
    const { duda } = con;
    if (!duda) return listo();
    // Se va cuando quedó guardado: si falla, la pregunta sigue para contestarla otra vez.
    run(
      async () => {
        const res = await sonDosPagosAction(id, duda.pagoId, duda.estado);
        if (res.ok) listo();
        return res;
      },
      "Listo, son dos pagos",
      undefined,
      "No pudimos guardar tu respuesta. Probá de nuevo.",
    );
  };

  return (
    <div
      role="note"
      style={{
        fontSize: 12,
        lineHeight: 1.45,
        padding: "8px 10px",
        borderRadius: 10,
        background: "var(--warn-soft, rgba(190,140,40,.12))",
        margin: "6px 0",
      }}
    >
      {con.duda ? (
        <PreguntaDeApplePay pago={con} />
      ) : (
        <>
          Parece el mismo que{" "}
          <strong>
            {con.description} · {importeExacto(con.amount, con.currency)} ·{" "}
            {formatDayMonthTiny(new Date(`${con.occurredOn}T00:00:00`))}
          </strong>{" "}
          que ya registraste.
        </>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button
          type="button"
          className="m-btn m-btn-primary"
          style={SM_BTN}
          disabled={pending}
          onClick={() =>
            run(
              () => unir(id, con),
              con.duda ? unidoConApplePay(con) : "Unido: un solo movimiento",
              // Si después descartan ese pago, el aviso vuelve: que se pueda ver.
              con.duda ? undefined : id,
            )
          }
        >
          Sí, es el mismo
        </button>
        <button
          type="button"
          className="m-btn m-btn-secondary"
          style={SM_BTN}
          disabled={pending}
          onClick={(e) => noEsElMismo(e.currentTarget)}
        >
          {con.duda ? "No, son dos" : "No, es otro"}
        </button>
      </div>
    </div>
  );
}
