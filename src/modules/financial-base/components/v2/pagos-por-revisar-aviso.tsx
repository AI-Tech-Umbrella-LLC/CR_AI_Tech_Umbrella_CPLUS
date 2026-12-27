import Link from "next/link";

import { HelpTip } from "@/components/shared/help-tip";
import { formatDayMonthTiny } from "@/lib/format";
import {
  AYUDA_POR_REVISAR,
  elMasReciente,
  importeExacto,
} from "@/modules/financial-base/engine/por-revisar";
import type { PagosPorRevisar } from "@/modules/financial-base/services/ingest-proposals-view";

/** A dónde lleva: las tarjetas «Falta el monto» y «Por revisar» de Transacciones. */
export const ANCLA_POR_REVISAR = "por-revisar";

/**
 * El aviso del panel de la web: hay pagos que llegaron solos y todavía no cuentan. Muestra el más
 * reciente y lleva a Transacciones, que es donde se les elige el sobre. Sin pagos no pinta nada.
 */
export function PagosPorRevisarAviso({
  pagos,
  separado = false,
}: {
  pagos: PagosPorRevisar;
  /** Con margen propio, donde quien lo pone no separa a sus hijos. */
  separado?: boolean;
}) {
  const cuantos = pagos.proposals.length + pagos.sinMonto.length;
  const pago = elMasReciente(pagos);
  if (!pago) return null;
  const monto = pago.amount === null ? "falta el monto" : importeExacto(pago.amount, pago.currency);
  return (
    <section
      className="card card-pad"
      aria-label="Pagos por guardar"
      style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "10px 16px",
        marginBottom: separado ? 18 : 0,
      }}
    >
      <div style={{ flex: "1 1 260px", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
          {cuantos === 1 ? "Tenés un pago por guardar" : `Tenés ${cuantos} pagos por guardar`}
          <HelpTip text={AYUDA_POR_REVISAR} label="Qué son los pagos por guardar" />
        </div>
        <div className="muted" style={{ fontSize: 13, marginTop: 4, overflowWrap: "anywhere" }}>
          {cuantos === 1 ? "" : "El más reciente: "}
          {pago.merchant ?? (pago.kind === "ingreso" ? "Ingreso" : "Pago")}, {monto},{" "}
          {formatDayMonthTiny(pago.occurredOn)}
        </div>
      </div>
      <Link className="btn btn-primary" href={`/transacciones#${ANCLA_POR_REVISAR}`}>
        {cuantos === 1 ? "Ver el pago" : `Ver los ${cuantos}`}
      </Link>
    </section>
  );
}
