/**
 * Una deuda guardada (`Debt`, la fila cruda) como valores del formulario de deuda. La usan la
 * pantalla de siempre y la hoja v2 (ola 2 del doc 24): precarga la edición y arrastra los campos
 * avanzados que el teléfono no edita, porque `debtColumns` borra lo que se omite.
 */
import type { Debt } from "@/modules/control";

import type { DebtValues } from "../(app)/deudas/debt-form";

export function valoresDeDeuda(d: Debt): DebtValues {
  return {
    name: d.name,
    debtType: d.debtType ?? undefined,
    bank: d.bank ?? undefined,
    balance: d.balance,
    originalAmount: d.originalAmount ?? undefined,
    currentPayment: d.currentPayment,
    minPayment: d.minPayment,
    apr: d.apr ?? undefined,
    termMonths: d.termMonths ?? undefined,
    currency: d.currency,
    delinquency: d.delinquency ?? undefined,
    stress: d.stress ?? undefined,
    rateType: d.rateType ?? undefined,
    rateIndex: d.rateIndex ?? undefined,
    rateSpread: d.rateSpread ?? undefined,
    introFixedMonths: d.introFixedMonths ?? undefined,
    introApr: d.introApr ?? undefined,
    startDate: d.startDate ?? undefined,
    extraMonthly: d.extraMonthly ?? undefined,
    insurance: d.insurance ?? undefined,
    notes: d.notes ?? undefined,
  };
}
