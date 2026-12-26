"use client";

import { useEffect, useRef, useState } from "react";

import { HelpTip } from "@/components/shared/help-tip";
import { formatDayMonthTiny } from "@/lib/format";
import type { PagoSinMontoView } from "@/modules/financial-base/services/ingest-proposals-view";

import { MChip, MContentCard } from "../../components/content-kit";
import { ConfirmDialog, CUR_OPTS, MoneyField, SheetSelect } from "../../components/form-kit";

/**
 * «Falta el monto»: pagos de Apple Wallet que llegaron sin importe. Va arriba de «Por revisar» en
 * la bandeja. La persona escribe cuánto pagó o dice que no fue una compra; si el banco avisa antes,
 * se completa solo. Las acciones las corre la bandeja (mismo ocultado, avisos y refresco).
 */

const AYUDA =
  "Apple Pay nos avisó del pago, pero no de cuánto fue. Si conectaste el correo de tu banco, se completa solo. Si no, escribilo acá.";

/** Solo el código: el símbolo ya va dentro del campo del monto. */
const MONEDAS = CUR_OPTS.map(({ value }) => ({ value, label: value }));

/** El botón compacto de la bandeja (el mismo de «Por revisar»): los dos entran juntos a 320 px. */
const SM_BTN: React.CSSProperties = { padding: "7px 11px", fontSize: 12.5 };

export function FaltaMonto({
  pagos,
  pending,
  guardandoId,
  onGuardar,
  onDescartar,
}: {
  pagos: PagoSinMontoView[];
  /** La bandeja entera está ocupada: nada se puede tocar. */
  pending: boolean;
  /** El pago que se está guardando ahora: solo ese dice «Guardando…». */
  guardandoId: string | null;
  onGuardar: (id: string, monto: number, moneda: string) => void;
  onDescartar: (id: string) => void;
}) {
  const [descartar, setDescartar] = useState<PagoSinMontoView | null>(null);

  // Al irse una fila, el foco que tenía se pierde: vuelve a la sección, no al inicio de la página.
  const seccion = useRef<HTMLElement>(null);
  const antes = useRef(pagos.length);
  useEffect(() => {
    if (pagos.length < antes.current && document.activeElement === document.body) {
      seccion.current?.focus({ preventScroll: true });
    }
    antes.current = pagos.length;
  }, [pagos.length]);

  return (
    <section ref={seccion} tabIndex={-1} aria-label="Falta el monto">
      <MContentCard style={{ marginBottom: 12 }}>
        <div className="between">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontWeight: 700, fontSize: 14 }}>Falta el monto</span>
            <HelpTip text={AYUDA} label="Por qué falta el monto" />
          </div>
          <MChip tone="warning">{pagos.length}</MChip>
        </div>
        {pagos.map((p) => (
          <Fila
            key={p.id}
            pago={p}
            pending={pending}
            guardando={guardandoId === p.id}
            onGuardar={(monto, moneda) => onGuardar(p.id, monto, moneda)}
            onDescartar={() => setDescartar(p)}
          />
        ))}

        <ConfirmDialog
          open={descartar !== null}
          title="¿No fue una compra?"
          message={
            descartar
              ? `Vamos a quitar el aviso de ${descartar.merchant ?? "este pago"}. No se registra ningún gasto.`
              : undefined
          }
          confirmLabel="Quitar aviso"
          pending={pending}
          onCancel={() => setDescartar(null)}
          onConfirm={() => {
            const p = descartar;
            setDescartar(null);
            if (p) onDescartar(p.id);
          }}
        />
      </MContentCard>
    </section>
  );
}

function Fila({
  pago,
  pending,
  guardando,
  onGuardar,
  onDescartar,
}: {
  pago: PagoSinMontoView;
  pending: boolean;
  guardando: boolean;
  onGuardar: (monto: number, moneda: string) => void;
  onDescartar: () => void;
}) {
  const [monto, setMonto] = useState<number | undefined>(undefined);
  const [moneda, setMoneda] = useState(pago.currency);
  // El botón se deshabilita mientras guarda y pierde el foco: si falló, vuelve a él.
  const boton = useRef<HTMLButtonElement>(null);
  const guardaba = useRef(false);
  useEffect(() => {
    if (guardando) guardaba.current = true;
    if (pending || !guardaba.current) return;
    guardaba.current = false;
    if (document.activeElement === document.body) boton.current?.focus({ preventScroll: true });
  }, [guardando, pending]);

  const comercio = pago.merchant ?? "Pago";
  const listo = monto !== undefined && monto > 0;

  return (
    <form
      aria-label={pago.merchant ? `Pago en ${pago.merchant}` : "Pago sin comercio"}
      style={{ padding: "11px 0", borderTop: "1px solid var(--border)", marginTop: 10 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (listo && !pending) onGuardar(monto, moneda);
      }}
    >
      <div style={{ fontWeight: 600, fontSize: 13.5, overflowWrap: "anywhere" }}>{comercio}</div>
      <div className="muted" style={{ fontSize: 11.5, marginBottom: 8 }}>
        {formatDayMonthTiny(pago.occurredOn)}, {pago.hora}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", columnGap: 8 }}>
        {/* El kit no asocia la etiqueta con el campo; este label sí le da nombre al monto. Si no
            entra una cifra de nueve dígitos, la moneda baja de línea. */}
        <label style={{ flex: "1 1 186px", minWidth: 0 }}>
          <MoneyField
            name="amount"
            label="¿Cuánto pagaste?"
            value={monto}
            onChange={(v) => !guardando && setMonto(v)}
            currency={moneda}
          />
        </label>
        <div role="group" aria-label="Moneda" style={{ flex: "0 0 108px" }}>
          <SheetSelect
            name="currency"
            label="Moneda"
            value={moneda}
            onChange={(v) => !guardando && setMoneda(v)}
            options={MONEDAS}
            sheetTitle="Moneda"
          />
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button
          ref={boton}
          type="submit"
          className="m-btn m-btn-primary"
          style={SM_BTN}
          disabled={!listo || pending}
        >
          {guardando ? "Guardando…" : "Guardar"}
        </button>
        <button
          type="button"
          className="m-btn m-btn-secondary"
          style={SM_BTN}
          disabled={pending}
          onClick={onDescartar}
        >
          No fue una compra
        </button>
      </div>
    </form>
  );
}
