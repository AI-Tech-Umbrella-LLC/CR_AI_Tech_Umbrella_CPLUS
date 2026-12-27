import { formatDayMonthTiny, formatMoney } from "@/lib/format";
import type { FilaDelArchivo } from "@/modules/financial-base/engine/comparar-archivo";

import css from "./resultado-del-archivo.module.css";

const SIN_TEXTO = { ingreso: "Ingreso", gasto: "Gasto", null: "Sin descripción" } as const;

/** El comercio, el día y el importe exacto. Con signo, salvo que todavía no se sepa cuál es. */
export function DatosDeLaFila({
  fila,
  nota,
}: {
  fila: Omit<FilaDelArchivo, "kind"> & { kind: FilaDelArchivo["kind"] | null };
  nota?: string;
}) {
  const signo = { ingreso: "+", gasto: "−", null: "" }[`${fila.kind}`];
  return (
    <>
      <span className={css.quien}>
        <span className={css.comercio}>{fila.description || SIN_TEXTO[`${fila.kind}`]}</span>
        <span className={css.nota}>{formatDayMonthTiny(fila.occurredOn)}</span>
        {nota ? <span className={css.nota}>{nota}</span> : null}
      </span>
      <span className={css.monto}>
        {signo}
        {formatMoney(fila.amount, fila.currency, Number.isInteger(fila.amount) ? 0 : 2)}
      </span>
    </>
  );
}
