"use client";

/**
 * «Registrar solo cuando ya conozco el comercio»: la misma fila para los pagos de Apple Wallet y
 * para los correos del banco. Cada uno guarda su preferencia; acá solo se dibuja.
 */
import { HelpTip } from "@/components/shared/help-tip";

const ETIQUETA = "Registrar solo cuando ya conozco el comercio";
/** La última palabra va pegada al «?», para que no quede solo en un renglón. */
const [INICIO, FINAL] = [ETIQUETA.slice(0, -"comercio".length), "comercio"];

export function Interruptor({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="sw-toggle">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="tr" />
    </label>
  );
}

export function RegistrarSolo({
  ayuda,
  checked,
  disabled,
  onChange,
}: {
  ayuda: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="notif" style={{ marginTop: 12 }}>
      <div>
        <div className="nt">
          {INICIO}
          <span style={{ whiteSpace: "nowrap" }}>
            {FINAL} <HelpTip text={ayuda} label="Qué pasa si lo enciendo" />
          </span>
        </div>
      </div>
      <Interruptor label={ETIQUETA} checked={checked} disabled={disabled} onChange={onChange} />
    </div>
  );
}
