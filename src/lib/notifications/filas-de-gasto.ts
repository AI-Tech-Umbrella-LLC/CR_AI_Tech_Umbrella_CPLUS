/**
 * Las dos filas del aviso de gastos, iguales en la web y en `/m`. Sin servidor: las leen los
 * componentes. Se muestran solo con la bandera de push prendida y el canal push encendido.
 */
import type { AjusteDeGasto, AjustesDeGasto } from "@/lib/notifications/preferences";

export type FilaDeGasto = { id: AjusteDeGasto; nombre: string; nota?: string; ayuda: string };

const FILAS: readonly FilaDeGasto[] = [
  {
    id: "gastoNuevo",
    nombre: "Gastos de tu banco",
    nota: "Te avisamos en el teléfono cuando el correo de tu banco trae uno.",
    ayuda:
      "Te decimos si el gasto ya quedó en su sobre o si falta elegirlo. Si llegan muchos juntos, va un solo aviso. Los que llegan de 9 de la noche a 7 de la mañana los ves en Transacciones, sin aviso.",
  },
  {
    id: "gastoConDetalle",
    nombre: "Mostrar monto y comercio",
    ayuda:
      "Se leen, junto con el sobre, sin desbloquear el teléfono, y pasan por Apple o Google. Si lo dejás apagado, el aviso dice «Tenés un gasto nuevo».",
  },
];

/** Las filas que corresponden: la del detalle solo si los avisos de gastos están prendidos. */
export function filasDeGasto(a: AjustesDeGasto): readonly FilaDeGasto[] {
  return a.gastoNuevo ? FILAS : FILAS.slice(0, 1);
}
