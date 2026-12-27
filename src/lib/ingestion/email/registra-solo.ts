/**
 * El aviso del banco que se registra solo.
 *
 * Con el interruptor de Configuración encendido, la compra con tarjeta de un comercio que ya tiene
 * sobre no espera en «Por revisar»: entra directo. Es una excepción angosta a «vos confirmás todo»,
 * así que cada condición tiene que cumplirse con certeza. Ante cualquier duda o error, el aviso
 * queda en «Por revisar», donde ya estaba: se guarda como pendiente ANTES de llegar acá.
 *
 * PURO y sin "server-only": la base entra por `AlmacenPropuestas`.
 */
import type { AlmacenPropuestas, DuenoAviso } from "@/lib/ingestion/email/une-wallet";
import { buscarCandidato, parecenElMismo, ventanaDeFechas } from "@/lib/ingestion/reconcile";
import { deburr } from "@/lib/ingestion/sources/common";
import type { WalletRegla } from "@/lib/ingestion/wallet/ingest";
import type { RawMovement } from "@/lib/ingestion/types";

/** La que dan las plantillas exactas de compra. La lectura general llega a 0,85 como mucho. */
export const CONFIANZA_DE_COMPRA = 0.95;

/**
 * Qué tiene que decir el correo de cada banco para saber que es una compra. Hace falta porque el
 * movimiento ya leído no dice de qué tipo es, y hay plantillas que dan la misma confianza a un
 * retiro (Banco Nacional), a cualquier «Tipo de Transacción» (BAC) o a una compra que no se aprobó
 * (Davivienda). Un banco que no está acá nunca se registra solo.
 */
const DICE_COMPRA: Record<string, (texto: string) => boolean> = {
  // El valor completo: «COMPRA REVERSADA» no es una compra.
  BAC: (t) => /tipo de transaccion\s*:?\s*compra\s*?(?:\n|$|\s+monto\b)/.test(t),
  BNCR: (t) => t.match(/comprobante de\s+([a-z ]+?)\s+realizad[ao]/)?.[1] === "compra",
  BCR: (t) => /tarjeta bcr/.test(t),
  DAVIVIENDA: (t) =>
    /transaccion realizada en[\s\S]+?con su tarjeta de (?:credito|debito)[\s\S]+?por (?:crc|usd)\s*[\d.,]*\d\s*,?\s*fue aprobada/.test(
      t,
    ),
  // «Tipo de Comercio» es el rubro: un cajero también tiene el suyo.
  PROMERICA: (t) => {
    const rubro = t.match(/tipo de comercio\s*:?\s*([\s\S]+?)\s*(?:ciudad\/pais|fecha\/hora|$)/);
    return (
      Boolean(rubro) &&
      !/\b(?:cash|cajeros?|atm|efectivo|financial|transfer|money)\b/.test(rubro![1]!)
    );
  },
};

/** BCR y Davivienda no dicen el tipo: si el comercio suena a otra cosa, no se registra solo. */
const NO_ES_COMPRA =
  /\b(?:sinpe|transferencias?|retiros?|cajeros?|atm|ath|efectivo|reversos?|reversion|anulacion|devolucion|pago (?:de )?(?:la )?tarjeta)\b/;

/** Lo que el correo diga de una compra que no quedó en pie. No tiene que calzar con el pie de
 *  siempre («si usted no realizó esta compra…»). */
export const SE_CAYO =
  /\b(?:reversad[ao]|reversos?|reversion|anulad[ao]|anulacion|devuelt[ao]|devolucion)\b|\bno (?:fue|se|ha sido) (?:aprob|autoriz|realiz|proces|complet)|\bno (?:aprobad|autorizad)[ao]/;

/** ¿El correo dice que la compra no quedó en pie (se anuló, se devolvió, no se aprobó)? */
export function compraSeCayo(texto: string): boolean {
  return SE_CAYO.test(deburr(texto).toLowerCase());
}

/** ¿El aviso es, con certeza, de una compra con tarjeta que se puede registrar? */
export function esCompraConTarjeta(m: RawMovement): boolean {
  if (m.kind !== "gasto" || m.confidence < CONFIANZA_DE_COMPRA) return false;
  if (!m.externalRef || !m.bankCode || !m.cardLast4 || !m.rawText) return false;
  // Una fecha que puso la app (la del correo) la tiene que ver la persona.
  if (!m.occurredOn || m.fechaEstimada) return false;
  if (NO_ES_COMPRA.test(deburr(`${m.merchant ?? ""} ${m.description}`).toLowerCase())) return false;
  if (compraSeCayo(m.rawText)) return false;
  return DICE_COMPRA[m.bankCode]?.(deburr(m.rawText).toLowerCase()) ?? false;
}

/** Un segundo intento para la escritura que, si falla, deja el aviso fuera de la vista. */
async function conReintento(escribir: () => Promise<boolean>): Promise<boolean> {
  return (await escribir().catch(() => false)) || (await escribir().catch(() => false));
}

/** Registra el aviso, ya guardado como pendiente. Devuelve la regla con la que se guardó; null =
 *  sigue en «Por revisar». */
export async function registrarSolo(
  m: RawMovement,
  dueno: DuenoAviso,
  avisoId: string,
  { registro, avisos }: Pick<AlmacenPropuestas, "registro" | "avisos">,
): Promise<WalletRegla | null> {
  if (!esCompraConTarjeta(m) || !m.merchant) return null;
  try {
    // La preferencia y la regla son de la persona dueña del correo, no de otra del hogar.
    if (!(await avisos.encendido(dueno.userId))) return null;
    const regla = await registro.reglaPara(dueno.userId, m.merchant);
    // Una regla que además vincula con una deuda o una meta mueve otro registro: lo confirma ella.
    if (!regla || regla.vinculada) return null;

    const esta = { ...m, id: avisoId };
    const { desde, hasta } = ventanaDeFechas([m])!;
    const otros = await registro.movimientosDelHogar(dueno.userId, desde, hasta);
    // Sin mirar el comercio, acá y con Apple Pay: a mano se anota «Almuerzo», no como lo llama el
    // banco. Mismo monto, moneda y fecha (±1 día) ya es una duda. `buscarCandidato` salta al propio.
    if (buscarCandidato({ ...esta, merchant: null }, otros)) return null;
    const pagos = await avisos.pagosDeApplePaySinAviso(dueno.userId, desde, hasta);
    const puedeSerApplePay = pagos.some((p) =>
      p.amount === null
        ? p.occurredOn === m.occurredOn
        : parecenElMismo(
            { ...esta, merchant: null },
            { ...p, amount: p.amount, id: "", kind: "gasto", merchant: null },
          ),
    );
    if (puedeSerApplePay) return null;

    if (!(await avisos.reclamar(avisoId))) return null;
    let gasto: { id: string } | null;
    try {
      gasto = await registro.crearTransaccion(
        dueno.userId,
        {
          amount: m.amount,
          currency: m.currency,
          occurredOn: m.occurredOn,
          merchant: m.merchant,
          cardLast4: m.cardLast4 ?? null,
          bankCode: m.bankCode,
          externalRef: m.externalRef,
          entroPor: "correo",
          confidence: m.confidence,
        },
        regla,
      );
    } catch {
      // Pudo guardarse y cortarse la respuesta: si el gasto está, el aviso no vuelve.
      gasto = await avisos.gastoCreado(dueno.userId, m).catch(() => null);
      if (!gasto) {
        await conReintento(() => avisos.devolver(avisoId));
        return null;
      }
    }
    // El gasto ya existe: si esto falla no se devuelve el aviso (quedarían los dos). Se pierde el
    // «Deshacer», no el gasto, que se puede borrar como cualquier otro.
    const { id } = gasto;
    await conReintento(() => avisos.anotarGasto(avisoId, id));
    return regla;
  } catch {
    return null;
  }
}
