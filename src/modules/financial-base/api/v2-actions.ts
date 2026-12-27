"use server";

/**
 * Server Actions de Base Financiera V2 (presupuesto, transacciones, cuentas).
 * Regla de oro: lo real vive en `transactions`; el presupuesto en `budget_items`.
 * Toda mutación revalida /mi-base-financiera y /dashboard.
 */
import { revalidarRuta } from "@/lib/revalidation/rutas-espejo";
import {
  budgetItemInputSchema,
  incomeSourceInputSchema,
  passiveIncomeStubInputSchema,
  txnInputSchema,
  accountInputSchema,
  ruleInputSchema,
  transferInputSchema,
  csvTxnSchema,
  categoryInputSchema,
  categoryMergeSchema,
  categoryDeleteSchema,
  categoryHideSchema,
  categoryForkSchema,
  categoryRevertSchema,
  templateInputSchema,
} from "@/modules/financial-base/schemas";
import type { CsvTxnInput } from "@/modules/financial-base/schemas";
import {
  createRule,
  updateRule,
  deleteRule,
  upsertRuleForMerchant,
} from "@/modules/financial-base/services/rules-service";
import {
  createCategory,
  updateCategory,
  deleteCategory,
  mergeCategory,
  hideCategory,
  forkCategory,
  unhideCategory,
  unforkCategory,
} from "@/modules/financial-base/services/categories-service";
import {
  listTemplates,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  touchTemplate,
} from "@/modules/financial-base/services/templates-service";
import {
  extractReceipt,
  type ReceiptExtraction,
} from "@/modules/financial-base/services/receipt-service";
import {
  createBudgetItem,
  updateBudgetItem,
  deleteBudgetItem,
  reassignBudgetItem,
  setCategoryBudget,
  copyPreviousMonthExpenseBudget,
  registerIncomeSource,
  updateIncomeSource,
  deleteIncomeSource,
  receivePartialIncome,
  monedaDeLaFuente,
  ensureRecurringIncome,
  removeOutOfPhaseIncomeLine,
  registerPassiveIncomeWithStub,
} from "@/modules/financial-base/services/budget-service";
import { monthPeriod } from "@/modules/financial-base/engine/period";
import { nombreMes } from "@/modules/financial-base/engine/frequency-copy";
import { getSobreRemaining } from "@/modules/financial-base/services/sobre-remaining";
import { getFxRates } from "@/lib/market-data/fx-rates";
import { convertCurrency } from "@/lib/fx";
import {
  sobreTrasGasto,
  type SobreRemaining,
} from "@/modules/financial-base/engine/sobre-remaining-copy";
import { userCurrentPeriod, userToday } from "@/lib/time/user-time";
import {
  createTransaction,
  updateTransaction,
  setTransactionCategory,
  deleteTransaction,
  duplicateTransaction,
  markReviewed,
  splitTransaction,
  createTransfer,
  importTransactions,
  getReceiptSignedUrl,
  LINKED_TXN_EDIT_BLOCKED,
} from "@/modules/financial-base/services/transaction-service";
import {
  createAccount,
  updateAccount,
  deleteAccount,
} from "@/modules/financial-base/services/accounts-service";
import {
  propagateLinkedTransaction,
  deleteLinkedTransaction,
  linkExistingTransaction,
} from "@/modules/financial-base/services/linked-transaction-service";
import { z } from "zod";
import { isSupabaseConfigured, requireUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  mapProposalRow,
  proposalToTxnInput,
} from "@/modules/financial-base/services/ingest-proposals-view";
import { logger } from "@/lib/logger";
import { ESTADOS_DE_PAGO, type EstadoDePago } from "@/lib/ingestion/dudas";
import { almacenDescarte, descartarPropuesta } from "@/lib/ingestion/email/une-wallet";
import {
  attachDuplicateHints,
  avisoDeRepetido,
  autoMergePendingProposal,
  mergeProposalIntoTransaction,
  unirAvisoConPago,
  type AutoMerged,
} from "@/modules/financial-base/services/reconcile-service";
import { recordarQueSonDos } from "@/modules/financial-base/services/pares-distintos-service";
import { deshacerRegistroSolo } from "@/modules/financial-base/services/registro-solo-service";
import { AppError } from "@/lib/errors";
import { getCargosRepetidos } from "@/modules/financial-base/services/cargos-repetidos-service";
import { syncDerivedBudget } from "@/modules/financial-base/services/derived-budget-service";
import {
  crearRecurrenteSumado,
  quitarRecurrenteSumado,
} from "@/modules/financial-base/services/recurrentes-sumados-service";
// `import type` y no runtime: en un fichero "use server" solo pueden EXPORTARSE funciones
// async, pero importar tipos es libre y desaparece al compilar.
import type { Jar } from "@/modules/financial-base/engine/expense-jars";
import type { Account, BudgetItem } from "@/modules/financial-base/types";

export type ActionResult = { ok: boolean; fieldErrors?: Record<string, string>; message?: string };

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const k = String(i.path[0] ?? "form");
    if (!out[k]) out[k] = i.message;
  }
  return out;
}

function revalidate() {
  revalidarRuta("/mi-base-financiera");
  revalidarRuta("/dashboard");
}

/** Rutas que pintan fuentes de ingreso. El móvil sale solo del espejo (#752). */
function revalidarIngresos() {
  // Las móviles ya no se listan a mano: `revalidarRuta` agrega las gemelas de
  // cada ruta web desde la tabla espejo (/m/ingresos, /m/mi-base-financiera, /m).
  revalidate();
  revalidarRuta("/ingresos");
}

// ---------- Presupuesto ----------
export async function addBudgetItemAction(raw: unknown): Promise<ActionResult> {
  const parsed = budgetItemInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await createBudgetItem(parsed.data);
    revalidate();
    return { ok: true };
  } catch (err) {
    logger.error("addBudgetItem fallido", { message: err instanceof Error ? err.message : "?" });
    return { ok: false, message: "No pudimos guardar el ítem de presupuesto." };
  }
}

export async function editBudgetItemAction(id: string, raw: unknown): Promise<ActionResult> {
  const parsed = budgetItemInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await updateBudgetItem(id, parsed.data);
    revalidate();
    return { ok: true };
  } catch (err) {
    logger.error("editBudgetItem fallido", { message: err instanceof Error ? err.message : "?" });
    return { ok: false, message: "No pudimos actualizar el presupuesto." };
  }
}

export async function removeBudgetItemAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false };
  try {
    await deleteBudgetItem(id);
    revalidate();
    return { ok: true };
  } catch (err) {
    // Las líneas derivadas quedan bloqueadas por assertManualItem: su mensaje
    // explica que hay que editarlas desde su módulo (lo muestra "Por reasignar").
    return { ok: false, message: err instanceof Error ? err.message : undefined };
  }
}

/**
 * Reasigna la categoría de una línea de presupuesto (frasco "Por reasignar").
 * El titular "Gasto planificado" NO cambia: la línea ya sumaba, solo pasa a
 * verse en el frasco que le corresponde.
 */
export async function reassignBudgetItemAction(raw: unknown): Promise<ActionResult> {
  const parsed = z
    .object({ budgetItemId: z.string().uuid(), categoryId: z.string().uuid() })
    .safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await reassignBudgetItem(parsed.data.budgetItemId, parsed.data.categoryId);
    revalidate();
    return { ok: true };
  } catch (err) {
    logger.error("reassignBudgetItem fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: "No pudimos reasignar la línea." };
  }
}

const envelopeBudgetSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  amount: z.number().nonnegative(),
  currency: z.string().length(3),
  periodMonth: z.number().int().min(1).max(12),
  periodYear: z.number().int().min(2000).max(3000),
  /**
   * El usuario ya vio y aceptó el aviso de "estás fuera de la ventana; esto queda
   * registrado". Sin esto, una edición fuera de ventana NO se ejecuta: devuelve
   * `needsConfirmation` para que la superficie pregunte.
   */
  confirmedOutsideWindow: z.boolean().optional(),
});

/**
 * Fija el presupuesto de un sobre del periodo (candado del tab de Gastos).
 *
 * ── LA VENTANA (días 1-5) ───────────────────────────────────────────────────
 * Dentro de la ventana se guarda y punto: es el momento previsto para configurar.
 *
 * Fuera de la ventana NUNCA se bloquea — se pide una confirmación y se registra. Esa es
 * la decisión de diseño central: la vida cambia a mitad de mes, y una app que le dice
 * "no" a un cambio real de circunstancias enseña a mentirle a la app. Lo que sí hace es
 * dejar rastro (`recordLateBudgetEdit`), porque un sobre ajustado cuatro veces tarde es
 * información valiosa: no dice "sos indisciplinado", dice "este presupuesto está mal
 * calibrado", y eso el asesor lo puede conversar.
 *
 * Quién decide si la ventana está abierta es el SERVIDOR, no el cliente. Si dependiera
 * de una bandera del formulario, el registro sería opcional para cualquiera que llame la
 * acción directo — y el contador dejaría de significar nada.
 */
export async function setEnvelopeBudgetAction(
  raw: unknown,
): Promise<ActionResult & { needsConfirmation?: boolean }> {
  const parsed = envelopeBudgetSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    const period = monthPeriod(parsed.data.periodYear, parsed.data.periodMonth);
    const { getVentana, recordLateBudgetEdit } = await import("@/lib/rhythm");
    const ventana = await getVentana(period);

    if (!ventana.abierta && !parsed.data.confirmedOutsideWindow) {
      return {
        ok: false,
        needsConfirmation: true,
        message:
          ventana.estado === "cerrada_por_el_usuario"
            ? "Ya cerraste la configuración de este mes. Podés ajustarlo igual; queda registrado."
            : "Estás fuera de la ventana de configuración. Podés ajustarlo igual; queda registrado.",
      };
    }

    await setCategoryBudget({
      categoryId: parsed.data.categoryId,
      name: parsed.data.name,
      amount: parsed.data.amount,
      currency: parsed.data.currency,
      period,
    });

    // Después de guardar, nunca antes: el contador registra ediciones que OCURRIERON.
    // `recordLateBudgetEdit` no lanza — si falla, el presupuesto ya está guardado y eso
    // es lo que le importa al usuario.
    if (!ventana.abierta) await recordLateBudgetEdit(parsed.data.categoryId, period);

    revalidate();
    return { ok: true };
  } catch (err) {
    logger.error("setEnvelopeBudget fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    const msg =
      err instanceof Error && err.message.includes("se deriva de una entidad")
        ? err.message
        : "No pudimos actualizar el presupuesto.";
    return { ok: false, message: msg };
  }
}

const copyMonthSchema = z.object({
  periodMonth: z.number().int().min(1).max(12),
  periodYear: z.number().int().min(2000).max(3000),
});

/** Copia el presupuesto de gasto del mes anterior (toolbar "Copiar mes anterior"). */
export async function copyPreviousMonthBudgetAction(
  raw: unknown,
): Promise<ActionResult & { copied?: number }> {
  const parsed = copyMonthSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    const copied = await copyPreviousMonthExpenseBudget(
      monthPeriod(parsed.data.periodYear, parsed.data.periodMonth),
    );
    revalidate();
    return { ok: true, copied };
  } catch (err) {
    logger.error("copyPreviousMonthBudget fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: "No pudimos copiar el presupuesto del mes anterior." };
  }
}

// ---------- Fuentes de ingreso (tab Ingresos · Fase 1) ----------
/**
 * Quita la línea del mes que quedó fuera de fase tras editar frecuencia/ancla.
 * Conserva la plantilla: la fuente sigue viva y volverá en el mes que le toque.
 */
export async function removeOutOfPhaseIncomeLineAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await removeOutOfPhaseIncomeLine(id);
    revalidarIngresos();
    return { ok: true };
  } catch (err) {
    logger.error("removeOutOfPhaseIncomeLine fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: "No pudimos quitar la línea de este mes." };
  }
}

export async function registerIncomeSourceAction(
  raw: unknown,
): Promise<ActionResult & { agendadoPara?: string }> {
  const parsed = incomeSourceInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    const alta = await registerIncomeSource(parsed.data);
    revalidarIngresos();
    // Cuando el alta NO crea línea de este mes (multi-mes anclada a futuro), la
    // UI tiene que decirlo: sin aviso parece que falló y la fuente se crea otra vez.
    if (alta.agendadoPara) {
      const { year, month } = alta.agendadoPara;
      return { ok: true, agendadoPara: `${nombreMes(month)} ${year}` };
    }
    return { ok: true };
  } catch (err) {
    logger.error("registerIncomeSource fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: "No pudimos registrar el ingreso." };
  }
}

export async function updateIncomeSourceAction(
  id: string,
  raw: unknown,
): Promise<ActionResult & { fueraDeFase?: boolean }> {
  const parsed = incomeSourceInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    const { fueraDeFase } = await updateIncomeSource(id, parsed.data);
    revalidarIngresos();
    // La línea de este mes puede haber quedado fuera de fase tras cambiar la
    // frecuencia o el ancla. No se borra sola: la UI pregunta.
    return fueraDeFase ? { ok: true, fueraDeFase: true } : { ok: true };
  } catch (err) {
    logger.error("updateIncomeSource fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: "No pudimos actualizar el ingreso." };
  }
}

export async function deleteIncomeSourceAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false };
  try {
    await deleteIncomeSource(id);
    revalidarIngresos();
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

const receivePartialIncomeSchema = z.object({
  budgetItemId: z.string().uuid(),
  amount: z.number({ error: "Monto inválido" }).positive("Debe ser mayor a 0"),
  date: z.string().min(8).max(10),
});

/** Recibido parcial (Fase 2): suma un ingreso confirmado a la barra de la fuente. */
export async function receivePartialIncomeAction(raw: unknown): Promise<ActionResult> {
  const parsed = receivePartialIncomeSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    const aviso = await avisoDeRepetido(raw, {
      kind: "ingreso",
      amount: parsed.data.amount,
      currency: await monedaDeLaFuente(parsed.data.budgetItemId),
      occurredOn: parsed.data.date,
    });
    if (aviso) return aviso;
    await receivePartialIncome(parsed.data);
    revalidarIngresos();
    return { ok: true };
  } catch (err) {
    logger.error("receivePartialIncome fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    const msg =
      err instanceof Error && err.message.includes("ya no existe")
        ? err.message
        : "No pudimos registrar lo recibido.";
    return { ok: false, message: msg };
  }
}

/** Copia al mes actual SOLO las fuentes de ingreso recurrentes del mes anterior. */
export async function ensureRecurringIncomeAction(
  raw: unknown,
): Promise<ActionResult & { copied?: number }> {
  const parsed = copyMonthSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    const copied = await ensureRecurringIncome(
      monthPeriod(parsed.data.periodYear, parsed.data.periodMonth),
    );
    revalidate();
    revalidarRuta("/ingresos");
    return { ok: true, copied };
  } catch (err) {
    logger.error("ensureRecurringIncome fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: "No pudimos copiar los ingresos del mes anterior." };
  }
}

/**
 * Registra un ingreso pasivo (renta/dividendos) creando un stub de inversión
 * vinculado a la fuente (Fase 3). Revalida Ingresos + Inversiones.
 */
export async function registerPassiveIncomeWithStubAction(raw: unknown): Promise<ActionResult> {
  const parsed = passiveIncomeStubInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await registerPassiveIncomeWithStub(parsed.data);
    revalidarIngresos();
    revalidarRuta("/patrimonio");
    return { ok: true };
  } catch (err) {
    logger.error("registerPassiveIncomeWithStub fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: "No pudimos registrar el ingreso pasivo." };
  }
}

// ---------- Transacciones (lo real) ----------
const previewSobreSchema = z.object({
  categoryId: z.string().uuid(),
  occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.number().positive().max(1e12),
  currency: z.string().min(3).max(4),
});

/**
 * Vista previa del sobre ANTES de guardar un gasto: cómo quedaría si se registra `amount` en
 * `currency` el día `occurredOn`. No escribe nada. El monto se pasa a la moneda del sobre con
 * las mismas tasas que el restante de después de guardar. `null` si no hay qué mostrar (sin
 * sesión, sobre que no es del usuario, tasas caídas para una moneda distinta): el formulario
 * simplemente no muestra la línea.
 */
export async function previewSobreAction(raw: unknown): Promise<SobreRemaining | null> {
  const parsed = previewSobreSchema.safeParse(raw);
  if (!parsed.success || !isSupabaseConfigured()) return null;
  const { categoryId, occurredOn, amount, currency } = parsed.data;
  try {
    const antes = await getSobreRemaining(categoryId, occurredOn);
    if (!antes) return null;
    let monto = amount;
    if (currency !== antes.currency) {
      const rates = await getFxRates();
      if (!rates[currency] || !rates[antes.currency]) return null;
      monto = convertCurrency(amount, currency, antes.currency, rates);
    }
    return sobreTrasGasto(antes, monto, currency);
  } catch {
    return null;
  }
}

/**
 * Alta de una transacción.
 *
 * Devuelve el RESTANTE del sobre cuando el movimiento es un gasto categorizado. Hasta ahora
 * solo lo hacía `confirmTransactionAction` (el camino del chat), así que registrar el mismo
 * gasto desde el tab de Gastos o desde Transacciones no decía cuánto quedaba — el dato existía
 * y no se mostraba. Es la mitad útil del registro: sin él, "✓ guardado" no responde la única
 * pregunta que el usuario tiene en ese momento.
 *
 * Va DESPUÉS de la escritura y es best-effort: `getSobreRemaining` lee fresco, así que el
 * restante ya descuenta lo recién registrado. Si falla, se devuelve `ok` igual y la superficie
 * muestra el mensaje genérico — nunca se pierde una transacción por no poder calcular un dato
 * informativo.
 */
export async function addTransactionAction(
  raw: unknown,
): Promise<
  ActionResult & { id?: string; sobre?: SobreRemaining; unido?: AutoMerged; repetido?: true }
> {
  const parsed = txnInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    if (parsed.data.kind !== "ajuste") {
      const vinculado = (parsed.data.linkedKind ?? "none") !== "none";
      const aviso = await avisoDeRepetido(raw, {
        ...parsed.data,
        kind: parsed.data.kind,
        merchant: vinculado
          ? null
          : (parsed.data.merchantOrSource ?? parsed.data.description ?? null),
      });
      if (aviso) return aviso;
    }
    const created = await createTransaction(parsed.data);
    // Fase 2: si quedó vinculada (a mano o por regla), escribe también el
    // registro especializado (pago de deuda / aporte a meta). Compensa si falla.
    if (created.linkedKind !== "none" && created.linkedId) {
      try {
        await propagateLinkedTransaction({
          transactionId: created.id,
          kind: parsed.data.kind,
          linkedKind: created.linkedKind,
          linkedId: created.linkedId,
          amount: parsed.data.amount,
          currency: created.currency,
          occurredOn: parsed.data.occurredOn,
        });
      } catch (propErr) {
        await deleteLinkedTransaction(created.id);
        throw propErr;
      }
    }
    revalidate();
    revalidarRuta("/transacciones");
    revalidarRuta("/deudas");
    revalidarRuta("/ahorro");

    let sobre: SobreRemaining | undefined;
    if (parsed.data.kind === "gasto" && parsed.data.categoryId) {
      sobre =
        (await getSobreRemaining(parsed.data.categoryId, parsed.data.occurredOn).catch(
          () => null,
        )) ?? undefined;
    }
    // Conciliador (camino inverso): si esto ya había llegado por correo y estaba
    // esperando en «Por revisar», se une solo en vez de quedar dos veces. Solo
    // para gasto/ingreso que NO vienen de la propia ingesta.
    let unido: AutoMerged | undefined;
    if (parsed.data.source !== "email" && parsed.data.kind !== "ajuste") {
      unido =
        (await autoMergePendingProposal({
          id: created.id,
          kind: parsed.data.kind,
          amount: parsed.data.amount,
          currency: created.currency,
          occurredOn: parsed.data.occurredOn,
          merchant: parsed.data.merchantOrSource ?? parsed.data.description ?? null,
          source: parsed.data.source,
          cardLast4: parsed.data.cardLast4,
          bankCode: parsed.data.bankCode,
          externalRef: parsed.data.externalRef,
        })) ?? undefined;
      if (unido) revalidarRuta("/transacciones");
    }
    return { ok: true, id: created.id, sobre, unido };
  } catch (err) {
    logger.error("addTransaction fallido", { message: err instanceof Error ? err.message : "?" });
    const msg =
      err instanceof Error && err.message.includes("ya no existe o no te pertenece")
        ? err.message
        : "No pudimos guardar la transacción.";
    return { ok: false, message: msg };
  }
}

const PROPOSAL_COLS =
  "id, kind, amount, currency, occurred_on, merchant, card_last4, confidence, bank_code, external_ref, source_kind";

/**
 * Correcciones que el usuario puede hacer ANTES de confirmar una propuesta, en la
 * misma fila, sin salir de la bandeja: el banco a veces trae el comercio críptico
 * («OPENAI *CHATGPT SU»), la fecha de posteo en vez de la de compra, o el usuario
 * quiere dejarla en su sobre y su cuenta de una vez. Todo opcional: sin overrides
 * es el mismo «un clic» de siempre.
 */
const proposalUuidOrNull = z.preprocess(
  (v) => (v === "" || v === undefined ? null : v),
  z.string().uuid().nullable(),
);
const proposalOverridesSchema = z.object({
  amount: z.number().positive().optional(),
  currency: z.string().trim().length(3).toUpperCase().optional(),
  occurredOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  merchant: z.string().trim().min(1).max(160).optional(),
  note: z.string().trim().max(280).optional(),
  categoryId: proposalUuidOrNull.optional(),
  accountId: proposalUuidOrNull.optional(),
  /** «Recordar este comercio»: con sobre elegido, crea/actualiza la regla del comercio
   *  para que la próxima vez ya se sepa a qué sobre va (Apple Pay y correos del banco). */
  recordarComercio: z.boolean().optional(),
});
export type ProposalOverrides = z.infer<typeof proposalOverridesSchema>;

/**
 * Confirma una propuesta de ingesta (bandeja "Por revisar"): crea la transacción
 * real por el mismo camino que addTransactionAction y marca la propuesta confirmed.
 * Claim atómico (update ... where status='pending') para evitar doble confirmación;
 * si la creación de la transacción falla, revierte el claim para poder reintentar.
 *
 * `overrides` aplica las correcciones del usuario: se guardan también en la
 * propuesta (para que el registro refleje lo que él confirmó, no lo que el
 * banco dijo) y viajan a la transacción con el sobre y la cuenta elegidos.
 */
export async function confirmIngestProposalAction(
  id: string,
  overrides?: ProposalOverrides,
): Promise<ActionResult> {
  const res = await confirmarPropuesta(id, overrides);
  return res.ok ? { ok: true } : res;
}

/** La confirmación, con el movimiento que creó: al confirmar varias hace falta para compararlas. */
async function confirmarPropuesta(
  id: string,
  overrides?: ProposalOverrides,
): Promise<ActionResult & { id?: string }> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await requireUser();
    const parsedOv = overrides ? proposalOverridesSchema.safeParse(overrides) : null;
    if (parsedOv && !parsedOv.success) {
      return { ok: false, message: "Revisá los datos corregidos." };
    }
    const ov = parsedOv?.data ?? {};
    const supabase = await createSupabaseServerClient();
    // Reclama la propuesta: solo una confirmación gana (RLS la acota al dueño).
    // Las correcciones se escriben en el mismo update: la propuesta queda como
    // el usuario la confirmó.
    const { data: claimed } = await supabase
      .from("ingest_proposals")
      .update({
        status: "confirmed",
        ...(ov.amount !== undefined ? { amount: ov.amount } : {}),
        ...(ov.currency ? { currency: ov.currency } : {}),
        ...(ov.occurredOn ? { occurred_on: ov.occurredOn } : {}),
        ...(ov.merchant ? { merchant: ov.merchant } : {}),
      })
      .eq("id", id)
      .eq("status", "pending")
      .select(PROPOSAL_COLS)
      .maybeSingle();
    if (!claimed) return { ok: false, message: "Ese pago ya no está disponible." };

    // No pasa: la base no deja confirmar una fila sin monto (ingest_proposals_monto_chk).
    const { amount } = claimed;
    if (amount === null) return { ok: false, message: "A ese pago le falta el monto." };

    const { data: cardRows } = await supabase
      .from("account_cards")
      .select("last4, label, holder_name");
    const view = mapProposalRow({ ...claimed, amount }, cardRows ?? []);

    const base = proposalToTxnInput(view);
    const res = await addTransactionAction({
      ...base,
      ...(ov.note ? { description: ov.note } : {}),
      ...(ov.categoryId !== undefined ? { categoryId: ov.categoryId } : {}),
      ...(ov.accountId !== undefined ? { accountId: ov.accountId } : {}),
      // La bandeja ya preguntó «¿es el mismo?» y la persona eligió registrarlo.
      allowDuplicate: true,
    });
    if (!res.ok) {
      // Revierte el claim: la transacción no se creó, la propuesta vuelve a pending.
      await supabase.from("ingest_proposals").update({ status: "pending" }).eq("id", id);
      return res;
    }
    // Qué gasto salió de este aviso: best-effort, el movimiento ya quedó registrado.
    if (res.id) {
      await supabase.from("ingest_proposals").update({ merged_into: res.id }).eq("id", id);
    }
    // «Recordar este comercio»: también best-effort.
    if (ov.recordarComercio && ov.categoryId && view.merchant) {
      try {
        await upsertRuleForMerchant(
          view.merchant,
          view.kind === "ingreso" ? "income" : "expense",
          ov.categoryId,
        );
      } catch (ruleErr) {
        logger.warn("confirmIngestProposal: no se pudo recordar el comercio", {
          message: ruleErr instanceof Error ? ruleErr.message : "?",
        });
      }
    }
    revalidarRuta("/transacciones");
    revalidarRuta("/dashboard");
    return { ok: true, id: res.id };
  } catch (err) {
    logger.error("confirmIngestProposal fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: "No pudimos confirmar el movimiento." };
  }
}

/**
 * Conciliador · «Sí, es el mismo»: une la propuesta al movimiento que ya existía
 * (recibo, manual, importado). No crea nada: el movimiento gana la referencia del
 * banco y la propuesta queda `merged`.
 */
export async function mergeIngestProposalAction(
  proposalId: string,
  transactionId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  const ids = z.object({ p: z.string().uuid(), t: z.string().uuid() }).safeParse({
    p: proposalId,
    t: transactionId,
  });
  if (!ids.success) return { ok: false, message: "Datos inválidos." };
  try {
    const res = await mergeProposalIntoTransaction(ids.data.p, ids.data.t);
    if (res.ok) {
      revalidarRuta("/transacciones");
      revalidarRuta("/m/transacciones");
      revalidarRuta("/dashboard"); // Hoy también avisa de lo que espera.
    }
    return res;
  } catch (err) {
    logger.error("mergeIngestProposal fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: "No pudimos unir el movimiento." };
  }
}

const unirAvisoSchema = z.object({
  avisoId: z.string().uuid(),
  pagoId: z.string().uuid(),
  estado: z.enum(ESTADOS_DE_PAGO),
});

/**
 * Duda resuelta · «Sí, es el mismo»: el aviso del banco se une al pago de Apple Pay. No crea
 * ningún gasto ni cambia un monto que ya estaba.
 */
export async function unirAvisoConPagoAction(
  avisoId: string,
  pagoId: string,
  estado: EstadoDePago,
): Promise<ActionResult> {
  const parsed = unirAvisoSchema.safeParse({ avisoId, pagoId, estado });
  if (!parsed.success) return { ok: false, message: "Datos inválidos." };
  const fallo = { ok: false, message: "No pudimos unir el pago. Probá de nuevo." };
  if (!isSupabaseConfigured()) return fallo;
  try {
    const res = await unirAvisoConPago(parsed.data.avisoId, parsed.data.pagoId, parsed.data.estado);
    // También si no se pudo: el pago o el aviso cambiaron y la bandeja está vieja.
    revalidarRuta("/transacciones");
    revalidarRuta("/dashboard");
    return res;
  } catch (err) {
    logger.error("unirAvisoConPago fallido", { message: err instanceof Error ? err.message : "?" });
    return fallo;
  }
}

/** Duda resuelta · «No, son dos»: se recuerda, para no volver a preguntar por ese par ni unirlo solo. */
export async function sonDosPagosAction(
  avisoId: string,
  pagoId: string,
  estado: EstadoDePago,
): Promise<ActionResult> {
  const fallo = { ok: false, message: "No pudimos guardar tu respuesta. Probá de nuevo." };
  const parsed = unirAvisoSchema.safeParse({ avisoId, pagoId, estado });
  if (!parsed.success || !isSupabaseConfigured()) return fallo;
  try {
    const { ok } = await recordarQueSonDos(
      parsed.data.avisoId,
      parsed.data.pagoId,
      parsed.data.estado,
    );
    revalidarRuta("/transacciones");
    revalidarRuta("/dashboard"); // La hoja de Hoy también lo pregunta.
    return ok
      ? { ok }
      : { ok, message: "Ese pago ya cambió. Revisá la lista para ver cómo quedó." };
  } catch (err) {
    logger.error("sonDosPagos fallido", { message: err instanceof Error ? err.message : "?" });
    return fallo;
  }
}

/** `pendientes`: las que siguen en la bandeja, porque fallaron o porque hay que preguntar. */
export type BatchResult = {
  ok: boolean;
  hechas: number;
  fallidas: number;
  pendientes?: string[];
  message?: string;
};

const idsSchema = z.array(z.string().uuid()).min(1).max(200);

/** ¿Esta propuesta parece uno de los movimientos registrados recién, pero llegado por otra puerta?
 *  Dos avisos de la misma puerta son dos compras: el banco no avisa dos veces. */
async function repiteAlgoRecien(id: string, recien: Set<string>): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("ingest_proposals")
    .select(PROPOSAL_COLS)
    .eq("id", id)
    .eq("status", "pending")
    .maybeSingle();
  if (!data || data.amount === null) return false;
  const pago = mapProposalRow({ ...data, amount: data.amount }, []);
  const parecido = (await attachDuplicateHints([pago])).get(id);
  if (!parecido || !recien.has(parecido.transactionId)) return false;
  const { data: txn } = await supabase
    .from("transactions")
    .select("origin")
    .eq("id", parecido.transactionId)
    .maybeSingle();
  return (txn?.origin === "apple_wallet") !== (pago.sourceKind === "apple_wallet");
}

/**
 * Lote: confirma varias propuestas de una (cargar el historial de un mes de un
 * toque). Cada una pasa por el mismo claim + alta que la confirmación individual;
 * una que falle no frena a las demás. `sobres` trae lo que la persona ya eligió en cada una.
 */
export async function confirmIngestProposalsBatchAction(
  ids: string[],
  sobres: Record<string, ProposalOverrides> = {},
): Promise<BatchResult> {
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return { ok: false, hechas: 0, fallidas: 0, message: "Selección inválida." };
  let hechas = 0;
  let fallidas = 0;
  // El mismo pago puede estar dos veces en la bandeja: el de Apple Pay y el aviso del banco. Al
  // registrar el primero, el segundo ya no entra solo: queda para que la persona diga si es el mismo.
  const recien = new Set<string>();
  let enDuda = 0;
  const pendientes: string[] = [];
  for (const id of parsed.data) {
    if (recien.size > 0 && (await repiteAlgoRecien(id, recien))) {
      enDuda += 1;
      pendientes.push(id);
      continue;
    }
    const r = await confirmarPropuesta(id, sobres[id]);
    if (r.ok) {
      hechas += 1;
      if (r.id) recien.add(r.id);
    } else {
      fallidas += 1;
      pendientes.push(id);
    }
  }
  return {
    ok: hechas > 0 || fallidas === 0,
    hechas,
    fallidas,
    pendientes,
    ...(enDuda > 0
      ? {
          message:
            `${enDuda === 1 ? "Uno quedó" : `${enDuda} quedaron`} sin registrar: ` +
            "se parece a otro que acabás de registrar. Decinos si es el mismo.",
        }
      : {}),
  };
}

/** Lote: descarta varias propuestas de una. */
export async function discardIngestProposalsBatchAction(ids: string[]): Promise<BatchResult> {
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return { ok: false, hechas: 0, fallidas: 0, message: "Selección inválida." };
  let hechas = 0;
  const pendientes: string[] = [];
  for (const id of parsed.data) {
    const r = await discardIngestProposalAction(id);
    if (r.ok) hechas += 1;
    else pendientes.push(id);
  }
  const fallidas = pendientes.length;
  return { ok: hechas > 0 || fallidas === 0, hechas, fallidas, pendientes };
}

const completarMontoSchema = z.object({
  id: z.string().uuid(),
  // Dos decimales guarda la base: menos de un céntimo quedaría en cero.
  amount: z.number().min(0.01).max(1e12),
  currency: z.string().trim().length(3).toUpperCase(),
});

/** `guardado`: el monto quedó, aunque el gasto siga esperando en «Por revisar». No es un error. */
export type MontoResult = ActionResult & { guardado?: true };

/** Lo que la persona puede elegir junto con el monto: el sobre, y corregir comercio, fecha o nota. */
const correccionesDelPagoSchema = proposalOverridesSchema.omit({ amount: true, currency: true });
export type CorreccionesDelPago = z.infer<typeof correccionesDelPagoSchema>;

/**
 * «Falta el monto»: la persona escribe cuánto pagó. Claim atómico (sin_monto → pending con el
 * monto), así un doble toque o el aviso del banco que llega a la vez no lo registran dos veces ni
 * se pisan; después sigue por la confirmación de siempre. Si esa confirmación falla, o si ya hay un
 * movimiento que parece el mismo, el pago queda en «Por revisar» con el monto ya puesto.
 *
 * `correcciones` (el sobre y lo que se haya corregido) sigue tal cual a esa confirmación.
 */
export async function completarMontoAction(
  id: string,
  monto: number,
  moneda: string,
  correcciones?: CorreccionesDelPago,
): Promise<MontoResult> {
  const parsed = completarMontoSchema.safeParse({ id, amount: monto, currency: moneda });
  if (!parsed.success) return { ok: false, message: "Escribí un monto mayor a cero." };
  const conCorrecciones = correccionesDelPagoSchema.safeParse(correcciones ?? {});
  if (!conCorrecciones.success) return { ok: false, message: "Revisá los datos corregidos." };
  const ov = conCorrecciones.data;
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "No pudimos guardar el monto. Probá de nuevo." };
  }
  try {
    await requireUser();
    const supabase = await createSupabaseServerClient();
    const { data: reclamado, error } = await supabase
      .from("ingest_proposals")
      .update({
        amount: parsed.data.amount,
        currency: parsed.data.currency,
        status: "pending",
        // Igual que al confirmar: la fila queda como la persona la corrigió, y con eso se compara.
        ...(ov.occurredOn ? { occurred_on: ov.occurredOn } : {}),
        ...(ov.merchant ? { merchant: ov.merchant } : {}),
      })
      .eq("id", parsed.data.id)
      .eq("status", "sin_monto")
      .select(PROPOSAL_COLS)
      .maybeSingle();
    if (error) throw new Error(error.code);
    if (!reclamado) return { ok: false, message: "Ese pago ya se completó." };

    // Recién ahora hay monto para comparar: si el gasto ya está (a mano, por el banco), la bandeja
    // pregunta «¿es el mismo?» en vez de registrarlo dos veces.
    const pago = mapProposalRow({ ...reclamado, amount: parsed.data.amount }, []);
    if ((await attachDuplicateHints([pago])).has(pago.id)) {
      revalidarRuta("/transacciones");
      revalidarRuta("/dashboard");
      return {
        ok: false,
        guardado: true,
        message:
          "Guardamos el monto. Se parece a un gasto que ya tenés: decinos si es el mismo en «Pagos por guardar».",
      };
    }

    const res = await confirmIngestProposalAction(
      parsed.data.id,
      Object.keys(ov).length > 0 ? ov : undefined,
    );
    if (res.ok) return res;
    revalidarRuta("/transacciones");
    revalidarRuta("/dashboard");
    return {
      ok: false,
      guardado: true,
      message: "Guardamos el monto, pero falta guardar el gasto. Está en «Pagos por guardar».",
    };
  } catch (err) {
    logger.error("completarMonto fallido", { message: err instanceof Error ? err.message : "?" });
    return { ok: false, message: "No pudimos guardar el monto. Probá de nuevo." };
  }
}

/** Descarta una propuesta o un pago sin monto (no crea transacción). Claim atómico. */
export async function discardIngestProposalAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await requireUser();
    const supabase = await createSupabaseServerClient();
    // Claim atómico (pending → discarded). Si era un pago de Apple Wallet con avisos del banco
    // unidos, esos avisos vuelven a «Por revisar»: el gasto no se pierde.
    const { ok } = await descartarPropuesta(id, almacenDescarte(supabase, logger));
    if (!ok) return { ok: false, message: "Ese movimiento ya no está disponible." };
    revalidarRuta("/transacciones");
    revalidarRuta("/dashboard");
    return { ok: true };
  } catch (err) {
    logger.error("discardIngestProposal fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: "No pudimos descartar el movimiento." };
  }
}

/** «Deshacer» de «Entraron solos»: borra el gasto y el aviso vuelve a «Por revisar». */
export async function deshacerRegistroSoloAction(id: string): Promise<ActionResult> {
  const NO_SE_PUDO = "No pudimos deshacerlo. Probá de nuevo.";
  if (!z.string().uuid().safeParse(id).success || !isSupabaseConfigured()) {
    return { ok: false, message: NO_SE_PUDO };
  }
  try {
    const res = await deshacerRegistroSolo(id);
    // También si no se pudo: la lista que ve la persona puede estar vieja.
    revalidate();
    revalidarRuta("/transacciones");
    revalidarRuta("/gastos");
    revalidarRuta("/deudas");
    revalidarRuta("/ahorro");
    return res;
  } catch (err) {
    logger.error("deshacerRegistroSolo fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: NO_SE_PUDO };
  }
}

const linkTxnSchema = z.object({
  transactionId: z.string().uuid(),
  linkedKind: z.enum(["debt", "goal", "holding", "policy", "rental"]),
  linkedId: z.string().uuid(),
});

/** Conciliación (Fase 6): vincula una transacción existente y propaga. */
export async function linkTransactionAction(raw: unknown): Promise<ActionResult> {
  const parsed = linkTxnSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await linkExistingTransaction(parsed.data);
    revalidate();
    revalidarRuta("/transacciones");
    revalidarRuta("/deudas");
    revalidarRuta("/ahorro");
    return { ok: true };
  } catch (err) {
    logger.error("linkTransaction fallido", { message: err instanceof Error ? err.message : "?" });
    const msg =
      err instanceof Error && err.message.includes("ya no existe o no te pertenece")
        ? err.message
        : "No pudimos vincular la transacción.";
    return { ok: false, message: msg };
  }
}

export async function editTransactionAction(id: string, raw: unknown): Promise<ActionResult> {
  const parsed = txnInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await updateTransaction(id, parsed.data);
    revalidate();
    return { ok: true };
  } catch (err) {
    logger.error("editTransaction fallido", { message: err instanceof Error ? err.message : "?" });
    // Bloqueo de edición de vinculadas: surface el mensaje que remite al origen.
    const msg =
      err instanceof Error && err.message === LINKED_TXN_EDIT_BLOCKED
        ? err.message
        : "No pudimos actualizar la transacción.";
    return { ok: false, message: msg };
  }
}

export async function removeTransactionAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false };
  try {
    // deleteTransaction ya revierte el ledger de la entidad vinculada
    // (reverseLinkedTransaction) y registra el borrado en el log del hogar (E3).
    await deleteTransaction(id);
    revalidate();
    return { ok: true };
  } catch (err) {
    // Propaga el mensaje (p.ej. el de solo-lectura del hogar) en vez de un fallo mudo.
    return { ok: false, message: err instanceof Error ? err.message : undefined };
  }
}

export async function duplicateTransactionAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false };
  try {
    await duplicateTransaction(id);
    revalidate();
    return { ok: true };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : undefined };
  }
}

export async function markReviewedAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false };
  try {
    await markReviewed(id);
    revalidate();
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function splitTransactionAction(
  id: string,
  parts: { amount: number; categoryId?: string | null; description?: string | null }[],
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false };
  try {
    await splitTransaction(id, parts);
    revalidate();
    return { ok: true };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : undefined };
  }
}

// ---------- Cuentas ----------
export async function addAccountAction(raw: unknown): Promise<ActionResult> {
  const parsed = accountInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await createAccount(parsed.data);
    revalidate();
    return { ok: true };
  } catch {
    return { ok: false, message: "No pudimos guardar la cuenta." };
  }
}

export async function editAccountAction(id: string, raw: unknown): Promise<ActionResult> {
  const parsed = accountInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await updateAccount(id, parsed.data);
    revalidate();
    return { ok: true };
  } catch {
    return { ok: false, message: "No pudimos actualizar la cuenta." };
  }
}

export async function removeAccountAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false };
  try {
    await deleteAccount(id);
    revalidate();
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

// ---------- Reglas de auto-categorización ----------
export async function addRuleAction(raw: unknown): Promise<ActionResult> {
  const parsed = ruleInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await createRule(parsed.data);
    revalidate();
    return { ok: true };
  } catch {
    return { ok: false, message: "No pudimos guardar la regla." };
  }
}

const assignCategorySchema = z.object({
  transactionId: z.string().uuid(),
  categoryId: z.string().uuid(),
  crearRegla: z.boolean().optional(),
  merchant: z.string().trim().max(160).optional(),
  type: z.enum(["expense", "income"]).optional(),
});

/**
 * Asigna el sobre (categoría) a una transacción sin clasificar y, opcional, crea la
 * regla para que la próxima del mismo comercio caiga sola. La regla es best-effort:
 * si falla, la categoría ya quedó asignada (no se pierde el avance del usuario).
 */
export async function assignCategoryAction(raw: unknown): Promise<ActionResult> {
  const parsed = assignCategorySchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  const { transactionId, categoryId, crearRegla, merchant, type } = parsed.data;
  try {
    await requireUser();
    await setTransactionCategory(transactionId, categoryId);

    if (crearRegla && merchant && type) {
      try {
        // UPSERT: re-clasificar "a futuros" actualiza la regla del comercio en vez de
        // duplicarla. Best-effort: la categoría ya quedó asignada arriba.
        await upsertRuleForMerchant(merchant, type, categoryId);
      } catch (ruleErr) {
        // La categoría ya se asignó; la regla es un extra opcional.
        logger.warn("assignCategory: no se pudo actualizar la regla", {
          message: ruleErr instanceof Error ? ruleErr.message : "?",
        });
      }
    }

    revalidarRuta("/transacciones");
    revalidarRuta("/gastos");
    revalidate();
    return { ok: true };
  } catch (err) {
    logger.error("assignCategory fallido", { message: err instanceof Error ? err.message : "?" });
    return { ok: false, message: "No pudimos clasificar el movimiento." };
  }
}

export async function editRuleAction(id: string, raw: unknown): Promise<ActionResult> {
  const parsed = ruleInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await updateRule(id, parsed.data);
    revalidate();
    return { ok: true };
  } catch {
    return { ok: false, message: "No pudimos actualizar la regla." };
  }
}

export async function removeRuleAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false };
  try {
    await deleteRule(id);
    revalidate();
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

// ---------- Transferencias entre cuentas ----------
export async function addTransferAction(raw: unknown): Promise<ActionResult> {
  const parsed = transferInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await createTransfer(parsed.data);
    revalidate();
    return { ok: true };
  } catch {
    return { ok: false, message: "No pudimos registrar la transferencia." };
  }
}

// ---------- Importación CSV ----------
export type ImportResult = { ok: boolean; count: number; skipped: number; message?: string };

export async function importTransactionsAction(
  rows: unknown[],
  accountId?: string,
): Promise<ImportResult> {
  if (!isSupabaseConfigured())
    return { ok: false, count: 0, skipped: 0, message: "Conecta Supabase." };
  const valid: CsvTxnInput[] = [];
  let skipped = 0;
  for (const r of rows ?? []) {
    const parsed = csvTxnSchema.safeParse(r);
    if (parsed.success) valid.push(parsed.data);
    else skipped += 1;
  }
  if (valid.length === 0)
    return { ok: false, count: 0, skipped, message: "No se encontraron filas válidas." };
  try {
    // accountId es la cuenta elegida en el modal (nivel-modal). Sin cuenta → null (comportamiento
    // anterior). RLS + el FK validan la propiedad; un id no-string se descarta.
    const account = typeof accountId === "string" && accountId ? accountId : null;
    const count = await importTransactions(valid, account);
    revalidate();
    return { ok: count > 0, count, skipped };
  } catch {
    return { ok: false, count: 0, skipped, message: "No pudimos importar." };
  }
}

// ---------- Recibo (signed URL) ----------
export async function getReceiptUrlAction(path: string): Promise<{ ok: boolean; url?: string }> {
  if (!isSupabaseConfigured() || !path) return { ok: false };
  try {
    const url = await getReceiptSignedUrl(path);
    return url ? { ok: true, url } : { ok: false };
  } catch {
    return { ok: false };
  }
}

// ---------- Categorías personalizadas ----------
export async function addCategoryAction(raw: unknown): Promise<ActionResult & { id?: string }> {
  const parsed = categoryInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    const id = await createCategory(parsed.data);
    revalidate();
    return { ok: true, id: id ?? undefined };
  } catch (err) {
    logger.error("addCategory fallido", { message: err instanceof Error ? err.message : "?" });
    return { ok: false, message: "No pudimos crear la categoría." };
  }
}

export async function editCategoryAction(id: string, raw: unknown): Promise<ActionResult> {
  const parsed = categoryInputSchema.partial().safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await updateCategory(id, parsed.data);
    revalidate();
    return { ok: true };
  } catch {
    return { ok: false, message: "No pudimos actualizar la categoría." };
  }
}

export async function removeCategoryAction(raw: unknown): Promise<ActionResult> {
  const parsed = categoryDeleteSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false };
  try {
    await deleteCategory(parsed.data.id, parsed.data.reassignToId ?? null);
    revalidate();
    return { ok: true };
  } catch {
    return { ok: false, message: "No pudimos eliminar la categoría." };
  }
}

export async function mergeCategoryAction(raw: unknown): Promise<ActionResult> {
  const parsed = categoryMergeSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false };
  try {
    await mergeCategory(parsed.data.fromId, parsed.data.intoId);
    revalidate();
    return { ok: true };
  } catch {
    return { ok: false, message: "No pudimos fusionar las categorías." };
  }
}

// ---------- Personalización por hogar (Fase 1: ocultar / forkear) ----------
/** Un error de gating (viewer del hogar) se surfacea; el resto es genérico. */
function personalizationError(err: unknown, fallback: string): string {
  return err instanceof Error && err.message.includes("editor del hogar") ? err.message : fallback;
}

/** Oculta una categoría base para el hogar, con reasignación opcional de movimientos. */
export async function hideCategoryAction(raw: unknown): Promise<ActionResult> {
  const parsed = categoryHideSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await hideCategory(parsed.data.baseId, parsed.data.reassignToId ?? null);
    revalidate();
    revalidarRuta("/gastos");
    return { ok: true };
  } catch (err) {
    logger.error("hideCategory fallido", { message: err instanceof Error ? err.message : "?" });
    return { ok: false, message: personalizationError(err, "No pudimos ocultar la categoría.") };
  }
}

/** Forkea una categoría base (copia editable del hogar). Devuelve el id de la copia. */
export async function forkCategoryAction(raw: unknown): Promise<ActionResult & { id?: string }> {
  const parsed = categoryForkSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    const id = await forkCategory(parsed.data.baseId, {
      name: parsed.data.name,
      icon: parsed.data.icon,
      color: parsed.data.color,
      isFavorite: parsed.data.isFavorite,
      isEssential: parsed.data.isEssential,
    });
    revalidate();
    revalidarRuta("/gastos");
    return { ok: true, id: id ?? undefined };
  } catch (err) {
    logger.error("forkCategory fallido", { message: err instanceof Error ? err.message : "?" });
    return {
      ok: false,
      message: personalizationError(err, "No pudimos personalizar la categoría."),
    };
  }
}

/** Re-muestra una categoría base oculta (revierte el override). */
export async function unhideCategoryAction(raw: unknown): Promise<ActionResult> {
  const parsed = categoryRevertSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await unhideCategory(parsed.data.baseId);
    revalidate();
    revalidarRuta("/gastos");
    return { ok: true };
  } catch (err) {
    logger.error("unhideCategory fallido", { message: err instanceof Error ? err.message : "?" });
    return { ok: false, message: personalizationError(err, "No pudimos restaurar la categoría.") };
  }
}

/** Deshace el fork de una categoría base (borra la copia y el override). */
export async function unforkCategoryAction(raw: unknown): Promise<ActionResult> {
  const parsed = categoryRevertSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await unforkCategory(parsed.data.baseId);
    revalidate();
    revalidarRuta("/gastos");
    return { ok: true };
  } catch (err) {
    logger.error("unforkCategory fallido", { message: err instanceof Error ? err.message : "?" });
    return {
      ok: false,
      message: personalizationError(err, "No pudimos deshacer la personalización."),
    };
  }
}

// ---------- Plantillas / favoritos ----------
export async function addTemplateAction(raw: unknown): Promise<ActionResult> {
  const parsed = templateInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await createTemplate(parsed.data);
    revalidate();
    return { ok: true };
  } catch {
    return { ok: false, message: "No pudimos guardar la plantilla." };
  }
}

export async function editTemplateAction(id: string, raw: unknown): Promise<ActionResult> {
  const parsed = templateInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error.issues) };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await updateTemplate(id, parsed.data);
    revalidate();
    return { ok: true };
  } catch {
    return { ok: false, message: "No pudimos actualizar la plantilla." };
  }
}

export async function removeTemplateAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false };
  try {
    await deleteTemplate(id);
    revalidate();
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/** Registra una transacción a partir de una plantilla (1 clic). */
export async function runTemplateAction(
  id: string,
  overrides?: {
    amount?: number;
    occurredOn?: string;
    allowDuplicate?: boolean;
    /** No cambia nada acá: distingue una plantilla de otra en `sinRepetir`. */
    plantilla?: string;
  },
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    const tpl = (await listTemplates()).find((t) => t.id === id);
    if (!tpl) return { ok: false, message: "Plantilla no encontrada." };
    const kind = tpl.kind;
    if (kind === "transferencia")
      return { ok: false, message: "Las transferencias no se registran por plantilla." };
    const amount = overrides?.amount ?? tpl.amount ?? 0;
    if (!(amount > 0)) return { ok: false, message: "La plantilla necesita un monto." };
    const iso = await userToday();
    const aviso =
      kind === "ajuste"
        ? null
        : await avisoDeRepetido(overrides, {
            kind,
            amount,
            currency: tpl.currency,
            occurredOn: overrides?.occurredOn ?? iso,
            merchant: tpl.merchantOrSource ?? tpl.note ?? null,
            categoryId: tpl.categoryId ?? null,
          });
    if (aviso) return aviso;
    await createTransaction({
      kind,
      amount,
      currency: tpl.currency,
      occurredOn: overrides?.occurredOn ?? iso,
      categoryId: tpl.categoryId ?? null,
      accountId: tpl.accountId ?? null,
      merchantOrSource: tpl.merchantOrSource ?? undefined,
      description: tpl.note ?? undefined,
      status: "confirmed",
      origin: "manual",
    });
    await touchTemplate(id);
    revalidate();
    return { ok: true };
  } catch (err) {
    logger.error("runTemplate fallido", { message: err instanceof Error ? err.message : "?" });
    return { ok: false, message: "No pudimos registrar desde la plantilla." };
  }
}

// ---------- OCR de recibos ----------
export type ScanResult = { ok: true; data: ReceiptExtraction } | { ok: false; message: string };

export async function scanReceiptAction(
  imageBase64: string,
  mimeType: string,
): Promise<ScanResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase." };
  if (!imageBase64) return { ok: false, message: "No llegó ninguna imagen." };
  if (imageBase64.length > 8_000_000) {
    return {
      ok: false,
      message: "La foto es demasiado pesada para escanearla, incluso comprimida.",
    };
  }
  try {
    const data = await extractReceipt(imageBase64, mimeType || "image/jpeg");
    if (!data.configured) {
      return {
        ok: false,
        message: "El escaneo con IA no está disponible (proveedor no configurado).",
      };
    }
    return { ok: true, data };
  } catch (err) {
    // El motivo REAL cuando existe: `AppError.userMessage` ya distingue timeout (IA-503), rate
    // limit del proveedor (IA-429), credencial (IA-401) y límite de IA del plan. El genérico
    // queda solo para lo que de verdad no sabemos, y el detalle estructurado va al log.
    const msg =
      err instanceof AppError
        ? err.userMessage
        : "No pudimos leer el recibo. Inténtalo de nuevo o regístralo manual.";
    logger.warn("scanReceipt fallido", {
      message: err instanceof Error ? err.message : "?",
      code: err instanceof AppError ? err.code : "UNKNOWN",
      detail: err instanceof AppError ? err.detail : undefined,
      bytesB64: imageBase64.length,
      mimeType,
    });
    return { ok: false, message: msg };
  }
}

/** Margen que se le da a la capa IA antes de seguir sin ella. No exportado: en un fichero
 *  "use server" solo pueden salir funciones async. */
const IA_SUGERENCIA_TIMEOUT_MS = 2500;

/**
 * Sugerencia de sobre a partir del comercio, para el alta rápida del móvil.
 *
 * Reproduce la MISMA cascada que ya corre al guardar (`createTransaction` →
 * `resolveAutoCategory`), y por ese orden exacto. Es deliberado: si la hoja mostrara una
 * cosa y el guardado asignara otra, el usuario vería su gasto cambiar de sobre solo. Lo
 * único que hace esta acción es ADELANTAR al usuario lo que va a pasar, para que pueda
 * corregirlo antes en vez de después.
 *
 *  1. `resolveAutoCategory` — historial del hogar y caché. Gratis, determinista, y valida
 *     que el destino sea HOJA, de la naturaleza correcta y no una categoría que el hogar
 *     ocultó. Cubre la mayoría de los casos, porque casi siempre se compra donde ya se
 *     compró.
 *  2. `suggestSobre` (Gemini) — solo si el paso 1 no dio nada. Sin historial no hay señal
 *     determinista que gastar, y es el único momento en que la IA aporta algo que no
 *     teníamos.
 *
 * Un `source` de "ia" NO trae las validaciones del paso 1, así que el llamador lo trata
 * como propuesta a confirmar, no como hecho.
 *
 * Lo que esta función NO puede hacer: necesita el COMERCIO, y el flujo rápido lo deja
 * plegado y opcional. Acelera el camino largo, no el de tres toques — ese lo resuelven los
 * chips de sobres frecuentes, que no dependen de nada remoto.
 *
 * Nunca lanza: cualquier fallo devuelve una sugerencia vacía. Quien llama guarda igual.
 */
export async function suggestSobreAction(
  merchant: string,
  sobres: { id: string; name: string }[],
  kind: "gasto" | "ingreso" = "gasto",
): Promise<{ categoryId: string | null; source: "historial" | "cache" | "ia" | null }> {
  const limpio = merchant.trim();
  if (limpio.length < 2 || sobres.length === 0) return { categoryId: null, source: null };
  try {
    await requireUser();
    const supabase = await createSupabaseServerClient();
    const { resolveAutoCategory, suggestSobre } =
      await import("@/modules/financial-base/services/ai-categorize");

    const firme = await resolveAutoCategory({ supabase, merchant: limpio, kind });
    if (firme) return { categoryId: firme.categoryId, source: firme.source };

    // Medido contra Gemini con la config real del provider: 7,1–10,4 s (mediana 7,7 s), y
    // 1 de cada 5 llamadas devolvió 503. En una hoja que aspira a menos de 15 s, esperar
    // eso es esperar más que todo el resto del flujo junto. Se le da un margen corto y, si
    // no llega, se descarta: el usuario guarda sin sobre y el movimiento cae en "Por
    // clasificar", que es exactamente para esto. La llamada de fondo termina sola y su
    // resultado alimenta la caché, así que el siguiente intento con ese comercio ya es
    // instantáneo por el paso 1.
    const ia = await Promise.race([
      suggestSobre(limpio, sobres),
      new Promise<null>((r) => setTimeout(() => r(null), IA_SUGERENCIA_TIMEOUT_MS)),
    ]);
    return ia?.categoryId
      ? { categoryId: ia.categoryId, source: "ia" }
      : { categoryId: null, source: null };
  } catch {
    return { categoryId: null, source: null };
  }
}

/**
 * Datos que necesita AddSpendForm (el MISMO form de gasto de /m/gastos), cargados BAJO
 * DEMANDA cuando el "+" de Inicio abre el gasto — NO en el arranque de Inicio.
 *
 * `getExpenseJarsAsOf` arrastra `loadBaseView` entero: es el agregado caro de la pantalla de
 * Gastos. Cargarlo en Inicio haría pagar a TODOS el coste de un formulario que solo abre
 * quien va a registrar un gasto. Aquí lo paga quien lo pide, en el momento en que lo pide.
 * Devuelve lo mismo que la página de Gastos pasa a AddSpendForm: jars + accounts + moneda.
 */
export async function getSpendFormDataAction(): Promise<{
  jars: Jar[];
  accounts: Account[];
  currency: string;
}> {
  try {
    await requireUser();
    const [{ loadBaseView }, { getExpenseJarsAsOf }] = await Promise.all([
      import("@/modules/financial-base/services/base-view"),
      import("@/modules/financial-base/services/expense-jars-service"),
    ]);
    const view = await loadBaseView();
    if (!view) return { jars: [], accounts: [], currency: "CRC" };
    const jars = await getExpenseJarsAsOf({
      tree: view.tree,
      period: await userCurrentPeriod(),
      asOf: await userToday(),
      currency: view.currency,
    });
    // Los jars completos, como los recibe AddSpendForm en /m/gastos (filtra a normales él
    // mismo con normalJarsWithEnvelopes): así el formulario de Inicio es idéntico al de Gastos.
    return { jars, accounts: view.accounts, currency: view.currency };
  } catch (err) {
    logger.warn("getSpendFormData fallido", { message: err instanceof Error ? err.message : "?" });
    return { jars: [], accounts: [], currency: "CRC" };
  }
}

/**
 * Datos del flujo de ingreso de /m/ingresos (FuentePicker → ReceiveForm), bajo demanda al
 * abrir el ingreso desde el "+" de Inicio. Fuentes = líneas de presupuesto income; recibido
 * del mes por fuente. Reusa el MISMO `loadBaseView`, sin frenar el arranque de Inicio.
 */
export async function getIncomeFormDataAction(): Promise<{
  sources: BudgetItem[];
  received: Record<string, number>;
  currency: string;
}> {
  try {
    await requireUser();
    const { loadBaseView } = await import("@/modules/financial-base/services/base-view");
    const view = await loadBaseView();
    if (!view) return { sources: [], received: {}, currency: "CRC" };
    const sources = view.budget.items.filter((b) => b.type === "income");
    return { sources, received: view.real.incomeReceivedBySource, currency: view.currency };
  } catch (err) {
    logger.warn("getIncomeFormData fallido", { message: err instanceof Error ? err.message : "?" });
    return { sources: [], received: {}, currency: "CRC" };
  }
}

// ---------- Recurrentes: un cargo que se repite ----------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Las rutas que cambian al sumar o quitar un recurrente: lo comprometido y el libre del mes. */
function revalidarRecurrentes() {
  revalidate();
  revalidarRuta("/gastos");
}

/**
 * «Un cargo se repite · Sumar» (Flujo · Recurrentes). No confía en lo que manda la pantalla: vuelve
 * a detectar el cargo en el servidor y suma SOLO uno que sigue repitiéndose y tiene sobre. Lo deja
 * como plantilla recurrente de gasto con su sobre, y materializa su línea del mes en curso.
 */
export async function sumarCargoRepetidoAction(clave: unknown): Promise<ActionResult> {
  if (typeof clave !== "string" || !clave.trim() || clave.length > 200)
    return { ok: false, message: "Cargo no válido." };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await requireUser();
    const { cargos, moneda } = await getCargosRepetidos();
    const cargo = cargos.find((c) => c.clave === clave);
    if (!cargo) return { ok: false, message: "Ese cargo ya no aparece como repetido." };
    if (!cargo.categoriaId)
      return {
        ok: false,
        message: "Ese cargo no tiene sobre: asignale uno en Transacciones y volvé a intentarlo.",
      };
    await crearRecurrenteSumado({
      nombre: cargo.nombre.trim() || "Cargo recurrente",
      monto: cargo.monto,
      moneda,
      categoriaId: cargo.categoriaId,
    });
    await syncDerivedBudget(await userCurrentPeriod());
    revalidarRecurrentes();
    return { ok: true };
  } catch (err) {
    logger.error("sumarCargoRepetido fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: "No se pudo sumar el cargo." };
  }
}

/** Quita un cargo que se había sumado: deja de contar desde este mes; lo pasado queda como fue. */
export async function quitarRecurrenteSumadoAction(id: unknown): Promise<ActionResult> {
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false, message: "Cargo no válido." };
  if (!isSupabaseConfigured()) return { ok: false, message: "Conecta Supabase para guardar." };
  try {
    await requireUser();
    const quitado = await quitarRecurrenteSumado(id);
    if (!quitado) return { ok: false, message: "Ese cargo ya no está entre tus recurrentes." };
    await syncDerivedBudget(await userCurrentPeriod());
    revalidarRecurrentes();
    return { ok: true };
  } catch (err) {
    logger.error("quitarRecurrenteSumado fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: "No se pudo quitar el cargo." };
  }
}
