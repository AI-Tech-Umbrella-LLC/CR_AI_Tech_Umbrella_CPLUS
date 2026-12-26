"use client";

/**
 * «Falta el monto»: pagos de Apple Wallet que llegaron sin importe (ingest_proposals, estado
 * 'sin_monto'). La persona escribe cuánto pagó o dice que no fue una compra; si el banco avisa
 * antes, el pago se completa solo y desaparece de acá. Sin pagos no dibuja nada. Solo interfaz: la
 * lógica vive en completarMontoAction y discardIngestProposalAction.
 */
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MoneyField } from "@/components/forms/money-field";
import { HelpTip } from "@/components/shared/help-tip";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatDayMonthTiny } from "@/lib/format";
import { parseMonto } from "@/lib/parse-monto";
import {
  completarMontoAction,
  discardIngestProposalAction,
  type MontoResult,
} from "@/modules/financial-base/api/v2-actions";
import type { PagoSinMontoView } from "@/modules/financial-base/services/ingest-proposals-view";

const AYUDA =
  "Apple Pay nos avisó del pago, pero no de cuánto fue. Si conectaste el correo de tu banco, se completa solo. Si no, escribilo acá.";

export function FaltaMontoCard({ pagos }: { pagos: PagoSinMontoView[] }) {
  const [hechos, setHechos] = useState<Set<string>>(() => new Set());
  const visibles = pagos.filter((p) => !hechos.has(p.id));

  // Al irse una fila, el foco que tenía se pierde: vuelve a la sección, no al inicio de la página.
  const seccion = useRef<HTMLElement>(null);
  const antes = useRef(visibles.length);
  useEffect(() => {
    if (visibles.length < antes.current && document.activeElement === document.body) {
      seccion.current?.focus({ preventScroll: true });
    }
    antes.current = visibles.length;
  }, [visibles.length]);

  if (visibles.length === 0) return null;

  return (
    <section
      ref={seccion}
      tabIndex={-1}
      className="card"
      aria-label="Falta el monto"
      style={{ padding: 0 }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "12px 18px",
          fontSize: 13,
          color: "var(--ink-2)",
        }}
      >
        <span
          className="chip"
          style={{ background: "var(--warn-soft)", color: "var(--warn-texto)", flex: "none" }}
        >
          {visibles.length}
        </span>
        <span style={{ fontWeight: 500 }}>Falta el monto</span>
        <HelpTip text={AYUDA} label="Por qué falta el monto" />
      </div>
      <div style={{ padding: "0 18px 4px" }}>
        {visibles.map((p) => (
          <Fila key={p.id} pago={p} onHecho={() => setHechos((prev) => new Set(prev).add(p.id))} />
        ))}
      </div>
    </section>
  );
}

function Fila({ pago, onHecho }: { pago: PagoSinMontoView; onHecho: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const inputId = useId();
  const [monto, setMonto] = useState("");
  const [moneda, setMoneda] = useState(pago.currency);
  const [descartando, setDescartando] = useState(false);
  const [ocupado, startTransition] = useTransition();
  // Qué se está haciendo: «Guardando…» no puede salir mientras se quita un aviso.
  const [guardando, setGuardando] = useState(false);

  const comercio = pago.merchant ?? "Pago";
  const etiqueta = pago.merchant ? `Pago en ${pago.merchant}` : "Pago sin comercio";
  const valor = parseMonto(monto);
  const listo = valor !== undefined && valor > 0;

  // El botón se deshabilita mientras guarda y pierde el foco: si falló, vuelve a él.
  const boton = useRef<HTMLButtonElement>(null);
  const estabaOcupado = useRef(false);
  useEffect(() => {
    if (!ocupado && estabaOcupado.current && document.activeElement === document.body) {
      boton.current?.focus({ preventScroll: true });
    }
    estabaOcupado.current = ocupado;
  }, [ocupado]);

  /** Refresca también si falla: el banco pudo completarlo, o quedó en «Por revisar». */
  const correr = (accion: () => Promise<MontoResult>, okMsg: string, errorMsg: string) => {
    startTransition(async () => {
      try {
        const res = await accion();
        if (res.ok) {
          toast(okMsg);
          onHecho();
        } else {
          toast(res.message ?? errorMsg, res.guardado ? "info" : "error");
        }
        router.refresh();
      } catch {
        toast(errorMsg, "error");
      }
    });
  };

  return (
    <form
      aria-label={etiqueta}
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "flex-end",
        gap: "6px 16px",
        // El aire de abajo lo pone el campo (.fld), y los botones lo igualan para alinear.
        padding: "12px 0 0",
        borderTop: "1px solid var(--line)",
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!listo || ocupado) return;
        setGuardando(true);
        correr(
          () => completarMontoAction(pago.id, valor, moneda),
          "Listo, gasto guardado",
          "No pudimos guardar el monto. Probá de nuevo.",
        );
      }}
    >
      <div style={{ flex: "1 1 180px", minWidth: 0, alignSelf: "flex-start" }}>
        <div style={{ fontWeight: 600, fontSize: 13.5, overflowWrap: "anywhere" }}>{comercio}</div>
        <div className="muted" style={{ fontSize: 12 }}>
          {formatDayMonthTiny(pago.occurredOn)}, {pago.hora}
        </div>
      </div>
      <div style={{ flex: "1 1 240px", minWidth: 0 }}>
        <MoneyField
          label="¿Cuánto pagaste?"
          inputId={inputId}
          amount={monto}
          // Sin `disabled`, que suelta el foco: mientras guarda, lo escrito no cambia.
          onAmount={(v) => !ocupado && setMonto(v)}
          currency={moneda}
          onCurrency={(v) => !ocupado && setMoneda(v)}
        />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
        <button
          ref={boton}
          type="submit"
          className="btn btn-primary"
          style={{ opacity: listo && !ocupado ? 1 : 0.6 }}
          disabled={!listo || ocupado}
        >
          {ocupado && guardando ? "Guardando…" : "Guardar"}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={ocupado}
          onClick={() => setDescartando(true)}
        >
          No fue una compra
        </button>
      </div>

      {descartando ? (
        <Modal title="¿No fue una compra?" onClose={() => setDescartando(false)}>
          <div className="modal-body">
            <p style={{ fontSize: 13.5, color: "var(--ink-2)", lineHeight: 1.55 }}>
              Vamos a quitar el aviso de <strong>{pago.merchant ?? "este pago"}</strong>. No se
              registra ningún gasto.
            </p>
          </div>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setDescartando(false)}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setDescartando(false);
                setGuardando(false);
                correr(
                  () => discardIngestProposalAction(pago.id),
                  "Aviso quitado",
                  "No pudimos quitar el aviso. Probá de nuevo.",
                );
              }}
            >
              Quitar aviso
            </button>
          </div>
        </Modal>
      ) : null}
    </form>
  );
}
