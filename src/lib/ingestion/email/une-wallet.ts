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
 * Si no hay propuesta pendiente de Wallet, el aviso se guarda como pendiente y RECIÉN AHÍ se busca:
 *  · un gasto de Wallet ya registrado que sea claramente el mismo y no haya recibido su aviso;
 *  · un pago de Wallet que llegó sin monto ('sin_monto'): el aviso le pone el monto.
 * El orden importa: si algo se corta a la mitad queda un pendiente de más, nunca un gasto perdido.
 *
 * Y si no hay ningún pago de Wallet, el aviso puede registrarse solo (`registra-solo.ts`), si la
 * persona lo encendió y ya conocemos el comercio.
 *
 * Al revés también: si la persona DESCARTA ese pago de Wallet, los avisos unidos vuelven a
 * «Por revisar» (`descartarPropuesta`), para que el gasto no se pierda.
 *
 * PURO y sin "server-only": la BD entra por `AlmacenPropuestas` / `AlmacenDescarte`; se prueba
 * sin BD.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { comercioParecido } from "@/lib/ai/duplicate-guard";
import {
  buscarCandidato,
  parecenElMismo,
  ventanaDeFechas,
  type Movimiento,
} from "@/lib/ingestion/reconcile";
import { registrarSolo } from "@/lib/ingestion/email/registra-solo";
import type { WalletAjustes, WalletRegla } from "@/lib/ingestion/wallet/ingest";
import type { PagoRegistrable, PagoSinAviso } from "@/lib/ingestion/wallet/registro";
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

/** Gasto ya registrado que vino de Wallet y todavía no recibió su aviso (bank_code null). */
export interface MovimientoWallet extends Movimiento {
  cardLast4: string | null;
}

/** Pago de Wallet anotado sin monto. `userId` = la persona que pagó, no la dueña del correo. */
export interface PagoWalletSinMonto {
  id: string;
  userId: string;
  occurredOn: string;
  merchant: string | null;
  cardLast4: string | null;
  externalRef: string | null;
}

/** Lo que el aviso le pone a un pago sin monto. Comercio y fecha son los del pago. */
export interface MontoDelAviso {
  amount: number;
  currency: string;
  confidence: number;
  card_last4?: string;
  bank_code?: string;
}

/** Un pago de Wallet que recién recibió su monto, listo para registrar. */
export interface PagoCompletado {
  amount: number;
  currency: string;
  occurredOn: string;
  merchant: string | null;
  cardLast4: string | null;
  bankCode: string | null;
  externalRef: string | null;
}

/** Registrar solo un pago recién completado. Todo con el usuario del PAGO. */
export interface RegistroDePagos {
  ajustes(userId: string): Promise<Pick<WalletAjustes, "enabled" | "autoConfirm"> | null>;
  reglaPara(userId: string, merchant: string): Promise<WalletRegla | null>;
  /** Gastos del hogar que entraron por otra puerta (a mano, recibo, correo). */
  movimientosDelHogar(userId: string, desde: string, hasta: string): Promise<Movimiento[]>;
  /** pending → confirmed, atómico. false = alguien más ya la tomó. */
  reclamarPendiente(id: string): Promise<boolean>;
  crearTransaccion(
    userId: string,
    pago: PagoRegistrable,
    regla: WalletRegla,
  ): Promise<{ id: string }>;
  /** confirmed → pending, si no se pudo crear el movimiento. false = no se pudo devolver. */
  devolverAPendiente(id: string): Promise<boolean>;
}

/** Lo propio de un aviso del banco que se registra solo. `userId` = la persona dueña del correo. */
export interface RegistroDeAvisos {
  /** ¿Tiene encendido «Registrar solo cuando ya conozco el comercio» para los correos? */
  encendido(userId: string): Promise<boolean>;
  /** Pagos de Apple Pay del hogar que esperan su aviso. Lanza si no se pudieron leer. */
  pagosDeApplePaySinAviso(userId: string, desde: string, hasta: string): Promise<PagoSinAviso[]>;
  /** pending → confirmed con la marca de que entró solo, atómico. false = no se tomó: si la base
   *  contestó con error, lo deja pendiente. */
  reclamar(avisoId: string): Promise<boolean>;
  /** Lo contrario, si no se creó el gasto. false = no se pudo. */
  devolver(avisoId: string): Promise<boolean>;
  /** El gasto que salió de este aviso, si llegó a guardarse. */
  gastoCreado(
    userId: string,
    m: Pick<RawMovement, "externalRef" | "bankCode">,
  ): Promise<{ id: string } | null>;
  /** Deja en el aviso qué gasto creó, para poder deshacerlo. false = no se guardó. */
  anotarGasto(avisoId: string, gastoId: string): Promise<boolean>;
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
  ): Promise<{ id: string } | "duplicado" | "error">;
  /** Completa la propuesta de Wallet (solo los campos dados). */
  completar(id: string, cambios: Enriquecimiento): Promise<void>;
  /** Gastos de Wallet de la cuenta, de esa fecha, sin aviso todavía. Más viejos primero. */
  movimientosWalletSinAviso(dueno: DuenoAviso, fecha: string): Promise<MovimientoWallet[]>;
  /** Le pone el banco (y la tarjeta) al movimiento SI sigue sin aviso. false = ya no. */
  reclamarMovimiento(
    id: string,
    cambios: Enriquecimiento & { bank_code: string },
  ): Promise<boolean>;
  /** Pagos 'sin_monto' de la cuenta en [desde, hasta]. Más viejos primero. */
  pagosSinMonto(dueno: DuenoAviso, desde: string, hasta: string): Promise<PagoWalletSinMonto[]>;
  /** sin_monto → pending con el monto. false = ya no estaba sin monto (nunca pisa uno escrito). */
  reclamarSinMonto(id: string, monto: MontoDelAviso): Promise<boolean>;
  /** El aviso pasa de 'pending' a 'merged'. false = quedó pendiente. */
  marcarUnido(
    avisoId: string,
    destino: { merged_into: string } | { merged_into_proposal: string },
  ): Promise<boolean>;
  registro: RegistroDePagos;
  avisos: RegistroDeAvisos;
}

export interface ResultadoGuardado {
  inserted: number;
  duplicated: number;
  /** Avisos unidos a un pago de Wallet que ya tenía monto (no quedan como pendientes). */
  unidos: number;
  /** Pagos de Wallet sin monto que un aviso completó. */
  completados: number;
  /** Avisos que entraron solos como gasto (tampoco quedan pendientes). */
  registrados: number;
}

/** Cómo quedó un gasto que llegó por el correo. No se cuenta el que solo se unió a un pago que ya
 *  tenía monto: de ese la persona ya sabía. */
export interface ComoQuedo {
  /** El aviso del banco que se guardó. */
  avisoId: string;
  /** Ya está en su sobre; si no, espera en «Por revisar». */
  guardado: boolean;
  /** El correo le puso el monto a un pago de Apple Pay. */
  completoPago: boolean;
}

/** Recibe cada gasto recién guardado, con su posición en el correo. Es solo un aviso: no espera
 *  nada ni cambia lo que se guarda. */
export type AlQuedar = (m: RawMovement, posicion: number, como: ComoQuedo) => void;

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

/** Los dos traen tarjeta y no es la misma: es la compra de otra persona del hogar o de otra tarjeta.
 *  Si a uno le falta, no se puede saber y mandan las demás condiciones. */
export function esOtraTarjeta(a: string | null | undefined, b: string | null | undefined): boolean {
  return Boolean(a && b && a !== b);
}

/** Confianza mínima del aviso para registrar el gasto sin que la persona lo confirme. */
export const CONFIANZA_PARA_REGISTRAR = 0.9;

/**
 * El aviso es de un gasto de Wallet que YA está registrado. Se une solo si es claramente el mismo:
 * mismo monto, moneda y fecha, comercio parecido con los dos comercios presentes y ninguna señal de
 * que sea otra tarjeta. Cada movimiento recibe un solo aviso: dos cafés iguales esperan dos avisos.
 */
async function unirAMovimiento(
  m: RawMovement,
  dueno: DuenoAviso,
  almacen: AlmacenPropuestas,
): Promise<string | null> {
  if (m.kind !== "gasto" || !m.bankCode) return null;
  const aviso: Movimiento = { ...comoMovimiento(m), id: "" };
  for (const mov of await almacen.movimientosWalletSinAviso(dueno, m.occurredOn)) {
    if (mov.occurredOn !== m.occurredOn || !parecenElMismo(aviso, mov)) continue;
    if (!comercioParecido(mov.merchant ?? "", m.merchant ?? "")) continue;
    if (esOtraTarjeta(mov.cardLast4, m.cardLast4)) continue;
    const reclamado = await almacen.reclamarMovimiento(mov.id, {
      bank_code: m.bankCode,
      ...(!mov.cardLast4 && m.cardLast4 ? { card_last4: m.cardLast4 } : {}),
    });
    if (reclamado) return mov.id;
  }
  return null;
}

/** El aviso le pone el monto a un pago de Wallet que llegó sin él. */
async function completarPago(
  m: RawMovement,
  dueno: DuenoAviso,
  almacen: AlmacenPropuestas,
): Promise<PagoWalletSinMonto | null> {
  if (m.kind !== "gasto") return null;
  const pagos = await almacen.pagosSinMonto(
    dueno,
    correrDia(m.occurredOn, -1),
    correrDia(m.occurredOn, 1),
  );
  const parecidos = pagos.filter(
    (p) =>
      comercioParecido(p.merchant ?? "", m.merchant ?? "") &&
      !esOtraTarjeta(p.cardLast4, m.cardLast4),
  );
  // Primero los de la misma fecha; dentro de cada grupo se conserva el orden (más viejo primero).
  const enOrden = [
    ...parecidos.filter((p) => p.occurredOn === m.occurredOn),
    ...parecidos.filter((p) => p.occurredOn !== m.occurredOn),
  ];
  for (const pago of enOrden) {
    const reclamado = await almacen.reclamarSinMonto(pago.id, {
      amount: m.amount,
      currency: m.currency,
      confidence: m.confidence,
      ...(m.cardLast4 ? { card_last4: m.cardLast4 } : {}),
      ...(m.bankCode ? { bank_code: m.bankCode } : {}),
    });
    if (reclamado) return pago;
  }
  return null;
}

/**
 * Registra solo el pago recién completado, con las mismas condiciones que la ruta de Wallet: la
 * persona que pagó lo tiene encendido, hay regla con sobre para el comercio y el gasto no entró ya
 * por otra puerta (alguien pudo anotarlo a mano al ver que faltaba el monto). Ante cualquier duda
 * o falla, el pago queda en «Por revisar» con su monto.
 *
 * `aSalvo` es false solo si el pago pudo quedar sin gasto y fuera de «Por revisar»: ahí el aviso del
 * banco tiene que seguir pendiente, porque es lo único que queda a la vista. `guardado`: si se
 * registró en su sobre.
 */
async function registrarSiCorresponde(
  pago: PagoWalletSinMonto,
  m: RawMovement,
  avisoId: string,
  registro: RegistroDePagos,
): Promise<{ aSalvo: boolean; guardado: boolean }> {
  const espera = { aSalvo: true, guardado: false };
  if (m.confidence < CONFIANZA_PARA_REGISTRAR || !pago.merchant) return espera;
  let reclamado = false;
  try {
    const ajustes = await registro.ajustes(pago.userId);
    if (!ajustes?.enabled || !ajustes.autoConfirm) return espera;
    const regla = await registro.reglaPara(pago.userId, pago.merchant);
    if (!regla) return espera;

    const completo: PagoCompletado = {
      amount: m.amount,
      currency: m.currency,
      occurredOn: pago.occurredOn,
      merchant: pago.merchant,
      cardLast4: m.cardLast4 ?? pago.cardLast4,
      bankCode: m.bankCode,
      externalRef: pago.externalRef,
    };
    const ventana = ventanaDeFechas([completo])!;
    const otros = (
      await registro.movimientosDelHogar(pago.userId, ventana.desde, ventana.hasta)
    ).filter((o) => o.id !== avisoId); // el propio aviso todavía está pendiente
    if (buscarCandidato({ ...completo, id: pago.id, kind: "gasto" }, otros)) return espera;

    reclamado = await registro.reclamarPendiente(pago.id);
    if (!reclamado) return espera;
    await registro.crearTransaccion(pago.userId, completo, regla);
    return { aSalvo: true, guardado: true };
  } catch {
    // Sin registrar: el pago vuelve a «Por revisar» y los demás avisos del correo continúan.
    if (!reclamado) return espera;
    return {
      aSalvo: await registro.devolverAPendiente(pago.id).catch(() => false),
      guardado: false,
    };
  }
}

function comoMovimiento(m: RawMovement): Omit<Movimiento, "id"> {
  return {
    kind: m.kind,
    amount: m.amount,
    currency: m.currency,
    occurredOn: m.occurredOn,
    merchant: m.merchant,
  };
}

/**
 * Guarda los movimientos de un correo. Cada uno se une a un pago de Wallet si lo hay (pendiente,
 * ya registrado o sin monto); si no, se registra solo si corresponde o espera en «Por revisar».
 */
export async function guardarAvisos(
  movimientos: RawMovement[],
  dueno: DuenoAviso,
  almacen: AlmacenPropuestas,
  alQuedar?: AlQuedar,
): Promise<ResultadoGuardado> {
  const res: ResultadoGuardado = {
    inserted: 0,
    duplicated: 0,
    unidos: 0,
    completados: 0,
    registrados: 0,
  };
  for (const [i, m] of movimientos.entries()) {
    // 1) Propuesta de Wallet pendiente, con monto.
    let wallet: PropuestaWallet | null = null;
    if (m.occurredOn) {
      const candidatos = await almacen.pendientesWallet(
        dueno,
        correrDia(m.occurredOn, -1),
        correrDia(m.occurredOn, 1),
      );
      wallet = buscarCandidato({ ...comoMovimiento(m), id: "" }, candidatos);
    }

    // 2) El aviso se guarda siempre, antes de reclamar nada más.
    const aviso = await almacen.insertar(m, dueno, wallet?.id ?? null);
    if (aviso === "duplicado") {
      res.duplicated += 1;
      continue;
    }
    if (aviso === "error") continue;
    if (wallet) {
      res.unidos += 1;
      const cambios = enriquecimientoDesdeAviso(wallet, m);
      if (Object.keys(cambios).length > 0) await almacen.completar(wallet.id, cambios);
      continue;
    }
    if (!m.occurredOn) {
      res.inserted += 1;
      continue;
    }

    // 3) Gasto de Wallet ya registrado.
    const movimientoId = await unirAMovimiento(m, dueno, almacen);
    if (movimientoId) {
      const unido = await almacen.marcarUnido(aviso.id, { merged_into: movimientoId });
      if (unido) res.unidos += 1;
      else res.inserted += 1;
      continue;
    }

    // 4) Pago de Wallet que llegó sin monto.
    const pago = await completarPago(m, dueno, almacen);
    if (pago) {
      res.completados += 1;
      // El aviso sale de «Por revisar» al final: si algo se corta mientras se registra, sigue ahí
      // (con la pregunta «¿es el mismo?» si el gasto alcanzó a crearse).
      const { aSalvo, guardado } = await registrarSiCorresponde(
        pago,
        m,
        aviso.id,
        almacen.registro,
      );
      const unido =
        aSalvo && (await almacen.marcarUnido(aviso.id, { merged_into_proposal: pago.id }));
      if (!unido) res.inserted += 1;
      alQuedar?.(m, i, { avisoId: aviso.id, guardado, completoPago: true });
      continue;
    }

    // 5) Compra en un comercio conocido: se registra sola si la persona lo encendió.
    if (await registrarSolo(m, dueno, aviso.id, almacen)) {
      res.registrados += 1;
      alQuedar?.(m, i, { avisoId: aviso.id, guardado: true, completoPago: false });
      continue;
    }

    // 6) Nada calza: queda en «Por revisar», como siempre.
    res.inserted += 1;
    alQuedar?.(m, i, { avisoId: aviso.id, guardado: false, completoPago: false });
  }
  return res;
}

// ── Descartar un pago de Wallet que tenía avisos unidos ─────────────────────────────────────────

/**
 * Lo que necesita el descarte. `reclamar` pasa la propuesta de 'pending' (o 'sin_monto') a
 * 'discarded' de forma atómica y dice de qué fuente era (null = ya no estaba disponible).
 * `liberarAvisos` devuelve a 'pending' los avisos 'merged' que apuntaban a ella.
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
        .in("status", ["pending", "sin_monto"])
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
