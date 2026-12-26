import { formatDayMonthTiny, formatMoney } from "@/lib/format";
import type {
  DuplicateHint,
  PagoEnDuda,
} from "@/modules/financial-base/services/reconcile-service";

/** Lo que se dice al unirlos: si el pago todavía no es un gasto, falta confirmarlo. */
export function unidoConApplePay(pago: PagoEnDuda): string {
  return pago.duda.estado === "registrado"
    ? "Listo, quedó un solo gasto"
    : "Listo, quedó un solo pago. Confirmalo en «Por revisar».";
}

/** Por qué par se pregunta en una fila. Contestar uno no calla otro que aparezca después. */
export const clavePregunta = (id: string, con: DuplicateHint | null | undefined): string =>
  `${id}:${con?.duda ? con.duda.pagoId : con?.transactionId}`;

/** La pregunta de una duda, para la fila del aviso del banco. La usan la web y /m; la piel la pone
 *  cada bandeja. */
export function PreguntaDeApplePay({ pago }: { pago: PagoEnDuda }) {
  const fecha = formatDayMonthTiny(pago.occurredOn);
  return (
    <span style={{ overflowWrap: "anywhere" }}>
      ¿Es el mismo pago? Apple Pay nos avisó de uno
      {pago.description ? (
        <>
          {" "}
          en <strong>{pago.description}</strong>
        </>
      ) : null}
      {pago.amount === null
        ? ` el ${fecha}, sin monto.`
        : ` por ${formatMoney(pago.amount, pago.currency)} el ${fecha}.`}
    </span>
  );
}
