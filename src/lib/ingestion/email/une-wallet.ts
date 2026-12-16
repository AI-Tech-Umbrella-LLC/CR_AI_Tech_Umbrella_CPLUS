/**
 * El aviso del banco que llega DESPUÉS de un pago de Apple Wallet.
 *
 * El atajo de Wallet deja el pago en «Por revisar» al instante; minutos u horas después llega el
 * correo del banco con la misma compra. Sin esto quedaban dos propuestas pendientes del mismo
 * gasto. Ahora, antes de guardar el aviso, se busca (con `reconcile.buscarCandidato`, ±1 día) una
 * propuesta PENDIENTE de Wallet del mismo hogar. Si hay match:
 *  · el aviso se guarda con status 'merged' y `merged_into_proposal` = la propuesta de Wallet,
 *    con su external_ref intacto (si el banco reenvía el correo, choca con el único como siempre);
 *  · la propuesta de Wallet se completa con lo que trae el banco y a ella le falta (card_last4,
 *    bank_code), sin pisar comercio ni monto.
 *
 * Una propuesta de Wallet que ya recibió su aviso no vuelve a ser candidata: dos cafés iguales por
 * Wallet y un aviso → el aviso se une a UNO; el segundo aviso, al otro.
 *
 * Al revés también: si la persona DESCARTA ese pago de Wallet, los avisos unidos vuelven a
 * «Por revisar» (`descartarPropuesta`), para que el gasto no se pierda.
 *
 * PURO y sin "server-only": la BD entra por `AlmacenPropuestas` / `AlmacenDescarte`; se prueba
 * sin BD.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { buscarCandidato, type Movimiento } from "@/lib/ingestion/reconcile";
import type { RawMovement } from "@/lib/ingestion/types";

/** `source_kind` de las propuestas que crea el atajo de Apple Wallet (POST /api/ingest/wallet). */
export const WALLET_SOURCE_KIND = "apple_wallet";

/** Propuesta pendiente de Wallet, candidata a recibir el aviso del banco. */
export interface PropuestaWallet extends Movimiento {
  cardLast4: string | null;
  bankCode: string | null;
}

/** Dueño del correo: la cuenta es el hogar si existe, si no el usuario. */
export interface DuenoAviso {
  userId: string;
  householdId: string | null;
}

/** Lo que se le completa a la propuesta de Wallet: solo campos que le faltaban. */
export interface Enriquecimiento {
  card_last4?: string;
  bank_code?: string;
}

export interface AlmacenPropuestas {
  /**
   * Propuestas PENDIENTES de Wallet de la cuenta con occurred_on en [desde, hasta] que todavía no
   * recibieron un aviso unido (ninguna fila 'merged' apunta a ellas).
   */
  pendientesWallet(dueno: DuenoAviso, desde: string, hasta: string): Promise<PropuestaWallet[]>;
  /** Inserta el aviso. `unidoA` = id de la propuesta de Wallet → status 'merged'. */
  insertar(
    m: RawMovement,
    dueno: DuenoAviso,
    unidoA: string | null,
  ): Promise<"ok" | "duplicado" | "error">;
  /** Completa la propuesta de Wallet (solo los campos dados). */
  completar(id: string, cambios: Enriquecimiento): Promise<void>;
}

export interface ResultadoGuardado {
  inserted: number;
  duplicated: number;
  /** Avisos unidos a una propuesta de Wallet (no quedan como pendientes). */
  unidos: number;
}

function correrDia(d: string, dias: number): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + dias);
  return t.toISOString().slice(0, 10);
}

/** Qué le falta a la propuesta de Wallet y trae el aviso. Nunca toca comercio ni monto. */
export function enriquecimientoDesdeAviso(
  wallet: Pick<PropuestaWallet, "cardLast4" | "bankCode">,
  aviso: Pick<RawMovement, "cardLast4" | "bankCode">,
): Enriquecimiento {
  const cambios: Enriquecimiento = {};
  if (!wallet.cardLast4 && aviso.cardLast4) cambios.card_last4 = aviso.cardLast4;
  if (!wallet.bankCode && aviso.bankCode) cambios.bank_code = aviso.bankCode;
  return cambios;
}

/**
 * Guarda los movimientos de un correo. Cada uno se une a una propuesta pendiente de Wallet si la
 * hay; si no, entra como propuesta pendiente, igual que antes.
 */
export async function guardarAvisos(
  movimientos: RawMovement[],
  dueno: DuenoAviso,
  almacen: AlmacenPropuestas,
): Promise<ResultadoGuardado> {
  const res: ResultadoGuardado = { inserted: 0, duplicated: 0, unidos: 0 };
  for (const m of movimientos) {
    let wallet: PropuestaWallet | null = null;
    if (m.occurredOn) {
      const candidatos = await almacen.pendientesWallet(
        dueno,
        correrDia(m.occurredOn, -1),
        correrDia(m.occurredOn, 1),
      );
      const cand: Movimiento = {
        id: "",
        kind: m.kind,
        amount: m.amount,
        currency: m.currency,
        occurredOn: m.occurredOn,
        merchant: m.merchant,
      };
      wallet = buscarCandidato(cand, candidatos);
    }

    const r = await almacen.insertar(m, dueno, wallet?.id ?? null);
    if (r === "duplicado") {
      res.duplicated += 1;
      continue;
    }
    if (r === "error") continue;
    if (!wallet) {
      res.inserted += 1;
      continue;
    }
    res.unidos += 1;
    const cambios = enriquecimientoDesdeAviso(wallet, m);
    if (Object.keys(cambios).length > 0) await almacen.completar(wallet.id, cambios);
  }
  return res;
}

// ── Descartar un pago de Wallet que tenía avisos unidos ─────────────────────────────────────────

/**
 * Lo que necesita el descarte. `reclamar` pasa la propuesta de 'pending' a 'discarded' de forma
 * atómica y dice de qué fuente era (null = ya no estaba pendiente). `liberarAvisos` devuelve a
 * 'pending' los avisos 'merged' que apuntaban a ella.
 */
export interface AlmacenDescarte {
  reclamar(id: string): Promise<{ sourceKind: string } | null>;
  liberarAvisos(walletId: string): Promise<number>;
}

/**
 * Descarta una propuesta. Si era un pago de Apple Wallet con avisos del banco unidos, esos avisos
 * vuelven a «Por revisar»: el aviso se había unido para no duplicar el gasto, no para perderlo.
 * Devuelve false si la propuesta ya no estaba pendiente.
 */
export async function descartarPropuesta(
  id: string,
  almacen: AlmacenDescarte,
): Promise<{ ok: boolean; liberados: number }> {
  const reclamada = await almacen.reclamar(id);
  if (!reclamada) return { ok: false, liberados: 0 };
  if (reclamada.sourceKind !== WALLET_SOURCE_KIND) return { ok: true, liberados: 0 };
  return { ok: true, liberados: await almacen.liberarAvisos(id) };
}

/** `AlmacenDescarte` sobre Supabase: el cliente de sesión (RLS) o el service-role. */
export function almacenDescarte(
  db: SupabaseClient<Database>,
  log: { warn: (msg: string, meta?: Record<string, unknown>) => void },
): AlmacenDescarte {
  return {
    async reclamar(id) {
      const { data } = await db
        .from("ingest_proposals")
        .update({ status: "discarded" })
        .eq("id", id)
        .eq("status", "pending")
        .select("source_kind")
        .maybeSingle();
      return data ? { sourceKind: data.source_kind } : null;
    },
    async liberarAvisos(walletId) {
      const { data, error } = await db
        .from("ingest_proposals")
        .update({ status: "pending", merged_into_proposal: null })
        .eq("merged_into_proposal", walletId)
        .eq("status", "merged")
        .select("id");
      if (error) {
        // El descarte ya quedó; si esto falla (p. ej. sin la migración), se registra y sigue.
        log.warn("ingesta: no se pudieron devolver los avisos unidos al pago de Wallet", {
          message: error.message,
        });
        return 0;
      }
      return data?.length ?? 0;
    },
  };
}
