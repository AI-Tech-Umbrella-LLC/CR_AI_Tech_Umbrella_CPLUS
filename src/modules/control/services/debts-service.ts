import "server-only";

/**
 * Overview de deudas para la sub-página /control-financiero/deudas.
 * Normaliza todos los montos a la moneda principal (para totales y estrategia)
 * y entrega datos serializables; el motor de amortización/estrategia (puro)
 * se ejecuta en el cliente para el control reactivo del pago extra.
 */
import {
  listDebts,
  listDebtPaymentDatesThisMonth,
} from "@/modules/control/services/control-service";
import type { AuthContext } from "@/lib/auth/auth-context";
import { getBaseSummary } from "@/modules/financial-base";
import { getDisplayCurrency } from "@/modules/financial-base";
import { convertCurrency } from "@/lib/fx";
import { getFxRates } from "@/lib/market-data/fx-rates";
import { effectiveApr, buildRateNote } from "@/modules/control/services/index-rates";
import { computeDueStatus } from "@/modules/control/engine/due-dates";
import type {
  Debt,
  DebtRateType,
  DebtRateIndex,
  DebtClassification,
} from "@/modules/control/types";

export interface DebtVM {
  id: string;
  name: string;
  debtType: string | null;
  bank: string | null;
  /** Moneda principal (montos ya normalizados). */
  currency: string;
  /** Lo que se debe hoy, con los pagos descontados. El mismo número del detalle y de Patrimonio. */
  balance: number;
  /** El mismo saldo, en la moneda de la deuda: lo muestra la fila cuando no es la de la app. */
  nativeBalance: number;
  originalAmount: number | null;
  /** TAE efectiva (índice + spread en variables; F5). */
  apr: number;
  rateType: DebtRateType | null;
  rateIndex: DebtRateIndex | null;
  rateSpread: number | null;
  /** Tasa introductoria (caso CR: N meses fija → variable). */
  introApr: number | null;
  introFixedMonths: number | null;
  minPayment: number;
  monthlyPayment: number;
  insurance: number;
  extraMonthly: number;
  termMonths: number | null;
  startDate: string | null;
  /** Nota cuando el índice movió la TAE (deudas variables). */
  rateNote: string | null;
  /** Próximo vencimiento estimado y aviso (≤2 días, sin pago del mes). */
  nextDue: string | null;
  dueSoon: boolean;
  paidThisMonth: boolean;
}

export interface DebtsOverview {
  currency: string;
  incomeMonthly: number;
  /** Sobrante mensual (free cashflow) — extra por defecto de la estrategia. */
  freeCashflow: number;
  /** Valores actuales de los índices (prime/tbp/tri) para el form. */
  indexRates: Record<string, number>;
  debts: DebtVM[];
  /** Deudas crudas (sin conversión) para precargar el form de edición. */
  raw: Debt[];
}

/** Per-debt canonical live balance for the read-only consumers (Patrimonio, cards). */
export interface DebtBalance {
  id: string;
  name: string;
  /** Live balance (anchor − payments), in the debt's NATIVE currency. */
  currentBalance: number;
  currency: string;
  classification: DebtClassification | null;
  /** Stored APR (for bad-debt / critical-debt classification), not the effective one. */
  apr: number | null;
  delinquency: Debt["delinquency"];
  /** Minimum payment (native currency). Carried so the AI's debt tools read the live balance
   *  AND the min payment from this single canonical source, never the stale alta anchor. */
  minPayment: number;
}

/**
 * El saldo de hoy de cada deuda, en su moneda. Es el mismo `balance` que da `listDebts` y que usa
 * `getDebtsOverview`. Quien la llama decide qué deudas contar (isCurrent, saldo > 0).
 */
export async function getCurrentDebtBalances(ctx?: AuthContext): Promise<DebtBalance[]> {
  const debts = await listDebts(ctx);
  return debts.map((d) => ({
    id: d.id,
    name: d.name,
    currentBalance: d.balance,
    currency: d.currency,
    classification: d.classification ?? null,
    apr: d.apr ?? null,
    delinquency: d.delinquency ?? null,
    minPayment: d.minPayment,
  }));
}

/**
 * Las deudas que ya se terminaron de pagar. Siguen en la tabla con su cuota puesta, así que quien
 * suma cuotas directo de la base tiene que saltárselas.
 */
export async function idsDeDeudasSaldadas(ctx?: AuthContext): Promise<Set<string>> {
  const debts = await listDebts(ctx);
  return new Set(debts.filter((d) => d.balance <= 0).map((d) => d.id));
}

export async function getDebtsOverview(
  indexRates: Record<string, number> = {},
  ctx?: AuthContext,
): Promise<DebtsOverview> {
  const [debts, base, currency, rates, paidThisMonthMap] = await Promise.all([
    listDebts(ctx),
    getBaseSummary(ctx),
    getDisplayCurrency(ctx),
    getFxRates(),
    listDebtPaymentDatesThisMonth(ctx),
  ]);

  const conv = (n: number, from: string) => convertCurrency(n, from, currency, rates);
  const now = new Date();

  const active = debts.filter((d) => d.isCurrent !== false);
  const vms: DebtVM[] = active.map((d) => {
    const due = computeDueStatus(
      { payDay: d.payDay, startDate: d.startDate, paymentDates: paidThisMonthMap[d.id] ?? [] },
      now,
    );
    const apr = effectiveApr(d, indexRates);
    // Una deuda ya pagada se sigue viendo en la lista, pero no tiene cuota ni vencimiento: si los
    // llevara, el pago del mes, el ratio de deuda y el plan sumarían plata que ya no se debe.
    const viva = d.balance > 0;
    return {
      id: d.id,
      name: d.name,
      debtType: d.debtType ?? null,
      bank: d.bank ?? null,
      currency,
      balance: conv(d.balance, d.currency),
      nativeBalance: d.balance,
      originalAmount: d.originalAmount != null ? conv(d.originalAmount, d.currency) : null,
      apr,
      rateType: d.rateType ?? null,
      rateIndex: d.rateIndex ?? null,
      rateSpread: d.rateSpread ?? null,
      introApr: d.introApr ?? null,
      introFixedMonths: d.introFixedMonths ?? null,
      minPayment: viva ? conv(d.minPayment, d.currency) : 0,
      monthlyPayment: viva ? conv(d.currentPayment, d.currency) : 0,
      insurance: viva && d.insurance != null ? conv(d.insurance, d.currency) : 0,
      extraMonthly: viva && d.extraMonthly != null ? conv(d.extraMonthly, d.currency) : 0,
      termMonths: d.termMonths ?? null,
      startDate: d.startDate ?? null,
      rateNote: buildRateNote(d, indexRates),
      nextDue: viva ? due.nextDue : null,
      dueSoon: viva && due.dueSoon,
      paidThisMonth: due.paidThisMonth,
    };
  });

  return {
    currency,
    incomeMonthly: base.indicators.incomeMonthly,
    freeCashflow: base.indicators.freeCashflow,
    indexRates,
    debts: vms,
    raw: active,
  };
}
