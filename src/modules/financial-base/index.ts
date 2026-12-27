/** Barrel público del Módulo 2 — Mi Base Financiera. */
export { monthlyize } from "./engine/monthlyize";
export type { Frequency } from "./engine/monthlyize";
export { computeBaseIndicators } from "./engine/base-engine";
export { computeHealthScore, OBJETIVO_DE_TASA_DE_AHORRO } from "./engine/health";
// A-01: Flujo del mes canónico
export { classifyTxnFlow, aggregateMonthFlow } from "./engine/month-flow";
export type { MonthFlow, FlowClass, MonthFlowRow } from "./engine/month-flow";
export { getMonthFlow } from "./services/month-flow-service";
// F3 · piloto: «Libre para gastar» (titular de Hoy y trayectoria de Gastos)
export {
  calcularLibreParaGastar,
  imputarCompromisos,
  fraccionIdealPorDia,
  TOLERANCIA_RITMO,
  DIAS_DE_MES_RECIEN_ABIERTO,
} from "./engine/free-to-spend";
export type {
  LibreParaGastar,
  VeredictoLibre,
  PuntoDeRitmo,
  CompromisoPendiente,
  EntradaLibreParaGastar,
  CompromisoDelMes,
  GastoDelMes,
  CobroEsperado,
  LineaDeGasto,
  MovimientoDeGasto,
} from "./engine/free-to-spend";
export { getLibreParaGastar } from "./services/free-to-spend-service";
export { lecturaDelRitmo, serieDelRitmo, sinIngresos } from "./engine/ritmo-lectura";
export type { LecturaRitmo, TonoRitmo, PuntoRitmoGrafico } from "./engine/ritmo-lectura";
// Piloto Inicio · Delta 1: helpers de datos
export { unbudgetedExpenseShare } from "./engine/budget-coverage";
export type { BudgetCoverage, KeyedValue } from "./engine/budget-coverage";
export type { HealthScore } from "./engine/health";
// Piloto Inicio · Delta 1: agregados de periodo para las fichas
export { getRealTotals } from "./services/transaction-service";
export type { RealTotals } from "./services/transaction-service";
export { getBudgetTotals } from "./services/budget-service";
export type { BudgetTotals } from "./services/budget-service";
export {
  getBaseSummary,
  getDisplayCurrency,
  getPrimaryCurrency,
  DISPLAY_CURRENCY_COOKIE,
} from "./services/base-service";
export {
  createTransaction,
  listTransactions,
  listTransactionsOnDate,
  listLinkedMovements,
  deleteTransaction,
} from "./services/transaction-service";
export type { LinkedMovement } from "./services/transaction-service";
// Reglas de comercio para la ingesta sin sesión (atajo de Apple Wallet).
export { findMatchingRuleForUser } from "./services/rules-service";
export { getLiquidityBalance } from "./services/liquidity-service";
// Cuentas del usuario (trazabilidad de liquidez para la IA).
export { listAccounts } from "./services/accounts-service";
// Resumen ligero de sobres (gasto favoritos + metas) agrupados por frasco, para la IA
// (contexto) y el router (intent determinista "listá mis sobres").
export { getEnvelopesSummary, formatEnvelopesReply } from "./services/envelopes-service";
export type { EnvelopesSummary } from "./services/envelopes-service";
// Líneas derivadas del presupuesto (renta/dividendos/…): wealth las sincroniza
// al registrar un pago para conciliarlo contra la barra "Recibido".
export {
  syncDerivedBudget,
  congelarDerivadasDelPeriodo,
  ingresoPasivoDerivadoPromedio,
  type IngresoPasivoPromedio,
} from "./services/derived-budget-service";
export { monthPeriod, previousMonthPeriod } from "./engine/period";
// Fase 3 · flujo inverso: al borrar un stub de inversión, wealth revierte las
// fuentes de ingreso vinculadas (dirección wealth → financial-base).
export { deleteIncomeSourcesByHolding } from "./services/budget-service";
// Headline de Gastos (planificado vs real por rango) — el widget de Presupuesto lo calca.
export { getExpenseRangeView } from "./services/expense-range-service";
// Árbol de categorías (grupo → hojas) para selectores de gasto reutilizables.
export {
  listCategoryTree,
  getCategoryNameMap,
  createCategory,
} from "./services/categories-service";
export type { CategoryNode } from "./services/categories-service";
export { groupByJar, monedaVinculadaEsCoherente } from "./engine/expense-jars";
export type { JarGroup } from "./engine/expense-jars";
// Sugerencia de sobre para el chat (IA acotada a los sobres del usuario + fallback historial)
// y listado "Frasco › Sobre" para el selector de la card de confirmación.
export {
  listSobresForKind,
  listAllSobresForKind,
  suggestSobreForChat,
  suggestSobreForChatFast,
} from "./services/ai-categorize";
export type { SobreOption } from "./services/ai-categorize";
// Restante de un sobre tras registrar un gasto (mensaje de éxito del chat).
export { getSobreRemaining } from "./services/sobre-remaining";
export type { SobreRemaining } from "./services/sobre-remaining";
// Orquestador de transacciones vinculadas: la puerta de entrada para que
// control/wealth/assistant registren eventos de dinero (CLAUDE.md).
export {
  registerLinkedTransaction,
  buildLinkedTransactionRow,
  deleteLinkedTransaction,
  propagateLinkedTransaction,
  getSystemCategoryId,
} from "./services/linked-transaction-service";
export {
  debtPaymentToTxn,
  policyPremiumToTxn,
  goalContributionToTxn,
  goalWithdrawalToTxn,
  goalSpendToTxn,
  dividendToTxn,
  rentalPaymentToTxn,
  holdingPurchaseToTxn,
  holdingSaleToTxn,
  purchaseExpenseAmount,
  positionIncreaseAmount,
} from "./engine/linked";
export type { BaseSummary } from "./services/base-service";
export type { BaseIndicators, IncomeSource, ExpenseItem, ExpenseNature } from "./types";
export type { Transaction, TxnKind, Period } from "./types";
/** Fija el presupuesto de un sobre del periodo (lo usa el tab de Gastos y el asesor). */
export { setEnvelopeBudgetAction } from "./api/v2-actions";

// Conciliador de ingesta (nivel B): unir propuestas con movimientos de otras puertas.
export {
  autoMergePendingProposal,
  mergeProposalIntoTransaction,
  attachDuplicateHints,
  avisoDeRepetido,
  buscarRepetido,
  type AutoMerged,
  type DuplicateHint,
} from "@/modules/financial-base/services/reconcile-service";
// Comercios y anomalías del gasto (F3 · piloto): motores puros y su servicio de solo lectura.
export { agregarComercios, claveDeComercio } from "./engine/comercios";
export type { ComercioAgregado, ComerciosDelPeriodo, GastoConComercio } from "./engine/comercios";
export { detectarAnomaliasDeGasto, ANOMALIA } from "./engine/anomalias-gasto";
export type {
  AnomaliaDeGasto,
  AnomaliaDeMovimiento,
  AnomaliaDeCategoria,
} from "./engine/anomalias-gasto";
export { getAnaliticaDeGasto, gastosDeLaVentana } from "./services/gasto-analitica-service";
export type {
  AnaliticaDeGasto,
  AnomaliaConNombre,
  GastoDeLaVentana,
} from "./services/gasto-analitica-service";
// Flujo · Resumen y Recurrentes: qué día se paga cada compromiso.
export {
  fechasDeCompromisos,
  diaHabitual,
  FECHA_DE_COMPROMISO,
} from "./engine/fechas-de-compromisos";
export type { FechaDeCompromiso, PagoPasado } from "./engine/fechas-de-compromisos";
// Hoy · Progreso: el histórico real mes a mes, el mismo de los gráficos de Flujo.
export { getRealHistory } from "./services/transaction-service";
export type { HistoryPoint } from "./services/transaction-service";
// Ingresos, leídos (F4 · Ingresos): motor puro y su servicio de solo lectura.
export {
  leerIngresos,
  estadoDeFuente,
  estabilidadDe,
  INGRESO,
} from "./engine/ingresos-inteligencia";
export type {
  FuenteDeIngreso,
  FuenteLeida,
  MesDeIngreso,
  EstadoDeFuente,
  NivelDeEstabilidad,
  InteligenciaDeIngreso,
} from "./engine/ingresos-inteligencia";
export { getInteligenciaDeIngreso } from "./services/ingresos-inteligencia-service";
export type { IngresosDelMes } from "./services/ingresos-inteligencia-service";
