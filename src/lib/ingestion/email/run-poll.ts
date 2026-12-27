import "server-only";

/**
 * Corredor del poller de ingesta por correo, compartido por el cron
 * (/api/ingest/email/poll) y por el botón «Buscar avisos ahora» de Configuración.
 * Abre el buzón IMAP, arma las dependencias con service-role y procesa lo no
 * leído. Sin sesión de usuario: quien lo llama decide quién puede dispararlo.
 */
import { after } from "next/server";
import { pushEnabled } from "@/lib/flags";
import { logger } from "@/lib/logger";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { parseNotification } from "@/lib/ingestion/sources";
import {
  fetchUnseen,
  processInboundEmails,
  type EmailIngestDeps,
  type ImapClient,
  type ImapMessage,
  type IngestSummary,
} from "@/lib/ingestion/email/imap-poller";
import {
  createExpungeClient,
  createImapClient,
  isEmailIngestConfigured,
} from "@/lib/ingestion/email/imap-client";
import { expungeExpiredMail, type ExpungeReport } from "@/lib/ingestion/email/expunge";
import { lookupOwnerByIngestAddress } from "@/lib/ingestion/email/address-lookup";
import {
  guardarAvisos,
  WALLET_SOURCE_KIND,
  type AlmacenPropuestas,
} from "@/lib/ingestion/email/une-wallet";
import {
  ajustesWallet,
  correoRegistraSolo,
  crearTransaccion,
  gastoDelAviso,
  movimientosDelHogar,
  pagosDeApplePaySinAviso,
  reglaPara,
} from "@/lib/ingestion/wallet/registro";
import { gastoPorAvisar, type GastoPorAvisar } from "@/lib/push/gasto-detectado";
import { readEffectivePlan } from "@/lib/auth/effective-plan";
import { can } from "@/lib/plan";

const PROVIDER = "email_ingest";

/**
 * La cola `ingest_proposals` para el poller, con service-role. Las propuestas pendientes de Apple
 * Wallet se buscan por cuenta (hogar si hay, si no usuario), igual que el único de external_ref.
 */
export function almacenPropuestas(
  supabase: ReturnType<typeof createServiceRoleClient>,
): AlmacenPropuestas {
  return {
    async pendientesWallet(dueno, desde, hasta) {
      let q = supabase
        .from("ingest_proposals")
        .select("id, kind, amount, currency, occurred_on, merchant, card_last4, bank_code")
        .eq("source_kind", WALLET_SOURCE_KIND)
        .eq("status", "pending")
        .gte("occurred_on", desde)
        .lte("occurred_on", hasta);
      q = dueno.householdId
        ? q.eq("household_id", dueno.householdId)
        : q.eq("user_id", dueno.userId).is("household_id", null);
      const { data, error } = await q;
      if (error) {
        // Sin candidatos el aviso entra como hoy: pendiente. Mejor dos que ninguno.
        logger.warn("email-ingest: no se pudieron leer los pagos de Wallet", {
          message: error.message,
        });
        return [];
      }
      // Lo pendiente siempre tiene monto (check de la base); el filtro es para el tipo.
      const filas = (data ?? []).flatMap((f) =>
        f.amount === null ? [] : [{ ...f, amount: f.amount }],
      );
      if (filas.length === 0) return [];

      // Las que ya recibieron su aviso no vuelven a ser candidatas (dos cafés iguales).
      const { data: unidas, error: errUnidas } = await supabase
        .from("ingest_proposals")
        .select("merged_into_proposal")
        .in(
          "merged_into_proposal",
          filas.map((f) => f.id),
        );
      if (errUnidas) {
        logger.warn("email-ingest: no se pudieron leer los avisos unidos", {
          message: errUnidas.message,
        });
        return [];
      }
      const yaUnidas = new Set((unidas ?? []).map((u) => u.merged_into_proposal));
      return filas
        .filter((f) => !yaUnidas.has(f.id))
        .map((f) => ({
          id: f.id,
          kind: f.kind,
          amount: Number(f.amount),
          currency: f.currency,
          occurredOn: f.occurred_on,
          merchant: f.merchant,
          cardLast4: f.card_last4,
          bankCode: f.bank_code,
        }));
    },

    async insertar(m, dueno, unidoA) {
      // Insert por fila para distinguir choques: el índice único es por expresión
      // (coalesce(household_id,user_id), external_ref) y parcial, así que no se
      // puede targetear con onConflict de PostgREST. Una violación 23505 = la misma
      // compra (cuenta, referencia) ya estaba → se cuenta como duplicado.
      const { data, error } = await supabase
        .from("ingest_proposals")
        .insert({
          user_id: dueno.userId,
          household_id: dueno.householdId,
          kind: m.kind,
          amount: m.amount,
          currency: m.currency,
          occurred_on: m.occurredOn,
          merchant: m.merchant,
          description: m.description,
          bank_code: m.bankCode,
          external_ref: m.externalRef,
          source_kind: m.sourceKind,
          confidence: m.confidence,
          card_last4: m.cardLast4 ?? null,
          raw_text: m.rawText,
          // La columna solo se nombra al unir: sin la migración aplicada (y sin pagos de Wallet,
          // que la traen después), el insert de siempre sigue funcionando igual.
          ...(unidoA
            ? { status: "merged" as const, merged_into_proposal: unidoA }
            : { status: "pending" as const }),
        })
        .select("id")
        .single();
      if (data) return { id: data.id };
      if (error?.code === "23505") return "duplicado";
      logger.warn("email-ingest: fallo al insertar propuesta", {
        message: error?.message ?? "insert sin fila",
      });
      return "error";
    },

    async completar(id, cambios) {
      // Solo si sigue pendiente: si la persona ya la confirmó, no se toca.
      const { error } = await supabase
        .from("ingest_proposals")
        .update(cambios)
        .eq("id", id)
        .eq("status", "pending");
      if (error) {
        logger.warn("email-ingest: no se pudo completar el pago de Wallet", {
          message: error.message,
        });
      }
    },

    async movimientosWalletSinAviso(dueno, fecha) {
      const q = supabase
        .from("transactions")
        .select("id, amount, currency, occurred_on, merchant_or_source, card_last4")
        .eq("origin", WALLET_SOURCE_KIND)
        .eq("kind", "gasto")
        .is("bank_code", null)
        .eq("occurred_on", fecha)
        .order("created_at", { ascending: true });
      const { data, error } = await (dueno.householdId
        ? q.eq("household_id", dueno.householdId)
        : q.eq("user_id", dueno.userId).is("household_id", null));
      if (error) {
        logger.warn("email-ingest: no se pudieron leer los gastos de Wallet", {
          message: error.message,
        });
        return [];
      }
      return (data ?? []).map((t) => ({
        id: t.id,
        kind: "gasto" as const,
        amount: Number(t.amount),
        currency: t.currency,
        occurredOn: t.occurred_on,
        merchant: t.merchant_or_source,
        cardLast4: t.card_last4,
      }));
    },

    async reclamarMovimiento(id, cambios) {
      const { data, error } = await supabase
        .from("transactions")
        .update(cambios)
        .eq("id", id)
        .is("bank_code", null)
        .select("id")
        .maybeSingle();
      if (error) {
        logger.warn("email-ingest: no se pudo unir el aviso a un gasto", {
          message: error.message,
        });
      }
      return Boolean(data);
    },

    async pagosSinMonto(dueno, desde, hasta) {
      const q = supabase
        .from("ingest_proposals")
        .select("id, user_id, occurred_on, merchant, card_last4, external_ref")
        .eq("source_kind", WALLET_SOURCE_KIND)
        .eq("status", "sin_monto")
        .gte("occurred_on", desde)
        .lte("occurred_on", hasta)
        .order("created_at", { ascending: true });
      const { data, error } = await (dueno.householdId
        ? q.eq("household_id", dueno.householdId)
        : q.eq("user_id", dueno.userId).is("household_id", null));
      if (error) {
        logger.warn("email-ingest: no se pudieron leer los pagos sin monto", {
          message: error.message,
        });
        return [];
      }
      return (data ?? []).map((p) => ({
        id: p.id,
        userId: p.user_id,
        occurredOn: p.occurred_on,
        merchant: p.merchant,
        cardLast4: p.card_last4,
        externalRef: p.external_ref,
      }));
    },

    async reclamarSinMonto(id, monto) {
      const { data, error } = await supabase
        .from("ingest_proposals")
        .update({ ...monto, status: "pending" })
        .eq("id", id)
        .eq("status", "sin_monto")
        .select("id")
        .maybeSingle();
      if (error) {
        logger.warn("email-ingest: no se pudo completar un pago sin monto", {
          code: error.code,
        });
      }
      return Boolean(data);
    },

    async marcarUnido(avisoId, destino) {
      const { data, error } = await supabase
        .from("ingest_proposals")
        .update({ ...destino, status: "merged" })
        .eq("id", avisoId)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();
      if (error) {
        logger.warn("email-ingest: el aviso quedó pendiente, no se pudo unir", {
          code: error.code,
        });
      }
      return Boolean(data);
    },

    registro: {
      ajustes: (userId) => ajustesWallet(supabase, userId),
      reglaPara: (userId, merchant) => reglaPara(supabase, userId, merchant),
      movimientosDelHogar: (userId, desde, hasta) =>
        movimientosDelHogar(supabase, userId, desde, hasta),

      async reclamarPendiente(id) {
        const { data } = await supabase
          .from("ingest_proposals")
          .update({ status: "confirmed" })
          .eq("id", id)
          .eq("status", "pending")
          .select("id")
          .maybeSingle();
        return Boolean(data);
      },

      async crearTransaccion(userId, pago, regla) {
        try {
          return await crearTransaccion(supabase, userId, pago, regla);
        } catch (err) {
          logger.warn("email-ingest: no se pudo registrar un gasto", {
            message: err instanceof Error ? err.message : "?",
          });
          throw err;
        }
      },

      async devolverAPendiente(id) {
        const { error } = await supabase
          .from("ingest_proposals")
          .update({ status: "pending" })
          .eq("id", id)
          .eq("status", "confirmed");
        if (error) {
          logger.error("email-ingest: un pago sin registrar no volvió a pendiente", {
            code: error.code,
          });
        }
        return !error;
      },
    },

    avisos: {
      encendido: (userId) => correoRegistraSolo(supabase, userId),
      pagosDeApplePaySinAviso: (userId, desde, hasta) =>
        pagosDeApplePaySinAviso(supabase, userId, desde, hasta),

      async reclamar(avisoId) {
        // La marca es propia de esta corrida: si la respuesta se corta, se devuelve solo lo que
        // tomó ella, nunca lo que la persona confirmó a mano en el medio.
        const marca = new Date().toISOString();
        const { data, error } = await supabase
          .from("ingest_proposals")
          .update({ status: "confirmed", registrado_solo_at: marca })
          .eq("id", avisoId)
          .eq("status", "pending")
          .select("id")
          .maybeSingle();
        if (!error) return Boolean(data);
        const { error: errVuelta } = await supabase
          .from("ingest_proposals")
          .update({ status: "pending", registrado_solo_at: null })
          .eq("id", avisoId)
          .eq("registrado_solo_at", marca);
        logger.warn("email-ingest: no se pudo tomar un aviso para registrarlo", {
          code: error.code,
          vuelta: errVuelta?.code ?? "ok",
        });
        return false;
      },

      async devolver(avisoId) {
        const { error } = await supabase
          .from("ingest_proposals")
          .update({ status: "pending", registrado_solo_at: null })
          .eq("id", avisoId)
          .eq("status", "confirmed")
          .is("merged_into", null);
        if (error) {
          logger.error("email-ingest: un aviso sin registrar no volvió a pendiente", {
            code: error.code,
            avisoId,
          });
        }
        return !error;
      },

      gastoCreado: (userId, m) => gastoDelAviso(supabase, userId, m),

      async anotarGasto(avisoId, gastoId) {
        const { error } = await supabase
          .from("ingest_proposals")
          .update({ merged_into: gastoId })
          .eq("id", avisoId)
          .eq("status", "confirmed");
        if (error) {
          logger.error("email-ingest: un gasto que entró solo quedó sin poder deshacerse", {
            code: error.code,
            avisoId,
          });
        }
        return !error;
      },
    },
  };
}

/** Construye las dependencias del poller con service-role + el cliente IMAP. `porAvisar` junta los
 *  gastos que hay que avisar en el teléfono; sin él, nada cambia. */
export function buildDeps(
  supabase: ReturnType<typeof createServiceRoleClient>,
  markSeenUid: (uid: number) => Promise<void>,
  porAvisar?: GastoPorAvisar[],
): EmailIngestDeps {
  return {
    lookupByAddress: (candidates: string[]) => lookupOwnerByIngestAddress(supabase, candidates),

    // Service-role: puede pedir el plan efectivo de cualquier id (con sesión, solo el propio).
    async puedeIngerir(owner): Promise<boolean | null> {
      const plan = await readEffectivePlan(supabase, owner.userId);
      return plan === null ? null : can(plan, "email_ingest");
    },

    async isProcessed(eventId: string): Promise<boolean> {
      const { data } = await supabase
        .from("processed_events")
        .select("event_id")
        .eq("provider", PROVIDER)
        .eq("event_id", eventId)
        .maybeSingle();
      return Boolean(data);
    },

    async markProcessed(eventId: string): Promise<void> {
      await supabase
        .from("processed_events")
        .upsert(
          { provider: PROVIDER, event_id: eventId },
          { onConflict: "provider,event_id", ignoreDuplicates: true },
        );
    },

    async saveProposals(movements, owner, correo) {
      return guardarAvisos(
        movements,
        owner,
        almacenPropuestas(supabase),
        porAvisar &&
          ((m, posicion, como) => {
            // Corre en medio del guardado: un fallo acá nunca puede cortarlo.
            try {
              const gasto = gastoPorAvisar(m, posicion, como, owner, correo);
              if (gasto) porAvisar.push(gasto);
            } catch {
              // Sin aviso.
            }
          }),
      );
    },

    async saveNotice(notice, owner): Promise<void> {
      const { error } = await supabase.from("ingest_notices").insert({
        user_id: owner.userId,
        household_id: owner.householdId,
        kind: notice.kind,
        from_address: notice.fromAddress,
        subject: notice.subject,
        snippet: notice.snippet,
        confirm_url: notice.confirmUrl,
        confirm_code: notice.confirmCode,
        message_id: notice.messageId,
      });
      // 23505 = ya estaba (mismo correo): idempotente, no es error.
      if (error && error.code !== "23505") {
        logger.warn("email-ingest: fallo al guardar aviso", { message: error.message });
      }
    },

    async markSeen(message: ImapMessage): Promise<void> {
      try {
        await markSeenUid(message.uid);
      } catch (err) {
        // Best-effort: si no se pudo marcar leído, el dedup por processed_events
        // evita reprocesar; solo quedará como no leído en el buzón.
        logger.warn("email-ingest: no se pudo marcar leído", {
          uid: message.uid,
          message: err instanceof Error ? err.message : "?",
        });
      }
    },
  };
}

/** Buzón abierto + mensajes sin leer + deps listas. Quien lo usa debe cerrar con `close()`. */
export async function openIngestMailbox(porAvisar?: GastoPorAvisar[]): Promise<{
  client: ImapClient;
  messages: ImapMessage[];
  deps: EmailIngestDeps;
  close: () => Promise<void>;
}> {
  const client = await createImapClient();
  const messages = await fetchUnseen(client);
  const supabase = createServiceRoleClient();
  const deps = buildDeps(supabase, (uid) => client.markSeen(uid), porAvisar);
  return { client, messages, deps, close: () => client.close().catch(() => {}) };
}

export type PollOutcome = { skipped: true; reason: string } | ({ skipped: false } & IngestSummary);

// Dos corridas simultáneas (cron + botón) leerían los mismos correos no leídos. El dedup por
// processed_events y los índices únicos lo hacen inocuo, pero no tiene sentido gastar dos
// conexiones IMAP: en la misma instancia se serializan.
let enCurso: Promise<PollOutcome> | null = null;

/** Los avisos al teléfono salen después de contestar: ni el cron ni «Buscar avisos ahora» esperan. */
function avisarDespues(gastos: GastoPorAvisar[]): void {
  const avisar = async () => {
    try {
      const { avisarGastos } = await import("@/lib/push/avisar-gastos");
      await avisarGastos(gastos);
    } catch {
      // Sin aviso. Los gastos ya están guardados.
    }
  };
  try {
    after(avisar);
  } catch {
    void avisar(); // Fuera de una petición no hay `after()`.
  }
}

async function runOnce(): Promise<PollOutcome> {
  if (!isEmailIngestConfigured()) {
    return { skipped: true, reason: "IMAP de ingesta no configurado" };
  }
  const porAvisar: GastoPorAvisar[] | undefined = pushEnabled() ? [] : undefined;
  const box = await openIngestMailbox(porAvisar);
  try {
    const summary = await processInboundEmails(box.messages, parseNotification, box.deps);
    return { skipped: false, ...summary };
  } finally {
    await box.close();
    // También si la lectura se cortó a la mitad: lo que alcanzó a guardarse se avisa.
    if (porAvisar?.length) avisarDespues(porAvisar);
  }
}

/**
 * Expurgo de retención del buzón (expunge.ts) con el cliente real. Lo dispara solo el cron, una
 * vez al día y DESPUÉS del poll de la misma petición, así que no compite con él por el buzón.
 */
export async function runImapExpunge(opts: { dryRun: boolean }): Promise<ExpungeReport> {
  const client = await createExpungeClient();
  try {
    return await expungeExpiredMail(client, { dryRun: opts.dryRun, log: logger });
  } finally {
    await client.close().catch(() => {});
  }
}

/** Corre el poller completo una vez. Si ya hay una corrida en esta instancia, se suma a ella. */
export function runEmailIngestPoll(): Promise<PollOutcome> {
  if (enCurso) return enCurso;
  const p = runOnce().finally(() => {
    enCurso = null;
  });
  enCurso = p;
  return p;
}
