import { formatDayMonthTiny } from "@/lib/format";
import { importeExacto } from "@/modules/financial-base/engine/por-revisar";
import type { PagoEnDuda } from "@/modules/financial-base/services/reconcile-service";

/** Lo que se dice al unirlos: si el pago todavía no es un gasto, falta confirmarlo. */
export function unidoConApplePay(pago: PagoEnDuda): string {
  return pago.duda.estado === "registrado"
    ? "Listo, quedó un solo gasto"
    : "Listo, quedó un solo pago. Está en «Pagos por guardar».";
}

/** Al contestar, el recuadro se va con el botón que tenía el foco: vuelve a su fila. */
export function volverALaFila(boton: HTMLElement): void {
  boton.closest<HTMLElement>("[data-fila]")?.focus({ preventScroll: true });
}

/** La pregunta de una duda, para la fila del aviso. La usan la web y /m; la piel la pone
 *  cada bandeja. */
export function PreguntaDeApplePay({ pago }: { pago: PagoEnDuda }) {
  const fecha = formatDayMonthTiny(pago.occurredOn);
  return (
    <span style={{ overflowWrap: "anywhere" }}>
      ¿Es el mismo pago? {pago.porNotificacion ? "Tu teléfono" : "Apple Pay"} nos avisó de uno
      {pago.description ? (
        <>
          {" "}
          en <strong>{pago.description}</strong>
        </>
      ) : null}
      {pago.amount === null
        ? ` el ${fecha}, sin monto.`
        : ` por ${importeExacto(pago.amount, pago.currency)} el ${fecha}.`}
    </span>
  );
}
