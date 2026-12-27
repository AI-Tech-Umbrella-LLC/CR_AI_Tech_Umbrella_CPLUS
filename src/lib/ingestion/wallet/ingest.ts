/**
 * Ingesta de un pago de Apple Wallet que manda el atajo de iOS (fase 1, sin app
 * nativa nueva). PURA sobre dependencias inyectadas, como el poller de correo: la
 * ruta `/api/ingest/wallet` arma las dependencias con service-role y aquí solo se
 * decide qué hacer.
 *
 * Reutiliza la tubería de ingesta:
 *  · el conciliador (`reconcile.buscarCandidato`) para no duplicar un gasto que ya
 *    entró por otra puerta (correo del banco, recibo, a mano) en ±1 día;
 *  · las reglas de comercio (`findMatchingRuleForUser`) para asociar el sobre;
 *  · la cola `ingest_proposals` (bandeja «Por revisar») cuando no hay regla.
 *
 * Toda respuesta trae `mensaje`: el atajo lo muestra tal cual en una notificación,
 * así que ningún camino debe terminar en un error sin texto.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import { buscarCandidato, ventanaDeFechas, type Movimiento } from "@/lib/ingestion/reconcile";
import { comercioParecido, normalizarComercio } from "@/lib/ai/duplicate-guard";
import { todayISOInTz } from "@/lib/time/user-time-core";
import { formatMoney } from "@/lib/format";
import { parsearMonto } from "@/lib/ingestion/wallet/amount";
import { esTextoDeRelleno } from "@/lib/ingestion/wallet/relleno";
import { hashTokenWallet, tokenDeAutorizacion } from "@/lib/ingestion/wallet/token";

export const WALLET_SOURCE_KIND = "apple_wallet";
const TZ_POR_DEFECTO = "America/Costa_Rica";

/** Atajos manda "" en los campos que Wallet no llenó: se tratan como ausentes. */
const textoOpcional = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().max(max).optional(),
  );

export const walletBodySchema = z.object({
  comercio: textoOpcional(160),
  monto: z
    .preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.union([z.string().max(64), z.number()]).optional(),
    )
    .optional(),
  tarjeta: textoOpcional(80),
  nombre: textoOpcional(160),
  fecha: textoOpcional(64),
});
export type WalletBody = z.infer<typeof walletBodySchema>;

export type WalletEstado =
  | "registrado"
  | "por-revisar"
  | "duplicado"
  | "desactivado"
  | "sin-monto"
  | "monto-pendiente"
  | "sin-plan"
  | "no-autorizado"
  | "limite"
  | "invalido"
  | "error";

export type WalletRespuesta = {
  status: number;
  body: { estado: WalletEstado; mensaje: string; url?: string };
};

export interface WalletToken {
  id: string;
  userId: string;
}

export interface WalletAjustes {
  enabled: boolean;
  autoConfirm: boolean;
  primaryCurrency: string;
  timezone: string | null;
}

export interface WalletRegla {
  categoryId: string;
  categoryName: string | null;
  accountId: string | null;
  /** La regla además vincula el gasto con una deuda, una meta u otra entidad. */
  vinculada?: true;
}

/** Lo que se va a registrar, ya normalizado. */
export interface PagoWallet {
  amount: number;
  currency: string;
  occurredOn: string;
  merchant: string | null;
  walletCard: string | null;
  cardLast4: string | null;
  externalRef: string;
  rawText: string;
}

/** Un pago que llegó con comercio pero sin importe: queda anotado hasta que se complete. */
export type PagoSinMonto = Omit<PagoWallet, "amount" | "merchant"> & { merchant: string };

/** Transacción del hogar tal como la lee la ruta para conciliar. */
export interface TxnParaConciliar {
  id: string;
  amount: number | string;
  currency: string;
  occurred_on: string;
  merchant_or_source: string | null;
  description: string | null;
  origin: string | null;
}

/** Propuesta pendiente del hogar tal como la lee la ruta para conciliar. */
export interface PropuestaParaConciliar {
  id: string;
  amount: number | string;
  currency: string;
  occurred_on: string;
  merchant: string | null;
  source_kind: string | null;
}

/**
 * Lo que el dedup ±1 día compara: gastos que entraron por OTRA puerta (correo del
 * banco, recibo, a mano). Lo que vino de Wallet se excluye: dos compras iguales el
 * mismo día (dos cafés de ₡2.500) son dos pagos, no uno. El reintento del MISMO
 * pago lo cubre `external_ref` (minuto). Puro.
 */
export function movimientosComparables(
  txns: TxnParaConciliar[],
  props: PropuestaParaConciliar[],
): Movimiento[] {
  const out: Movimiento[] = [];
  for (const t of txns) {
    if (t.origin === WALLET_SOURCE_KIND) continue;
    out.push({
      id: t.id,
      kind: "gasto",
      amount: Number(t.amount),
      currency: t.currency,
      occurredOn: t.occurred_on,
      merchant: t.merchant_or_source ?? t.description ?? null,
    });
  }
  for (const p of props) {
    if (p.source_kind === WALLET_SOURCE_KIND) continue;
    out.push({
      id: p.id,
      kind: "gasto",
      amount: Number(p.amount),
      currency: p.currency,
      occurredOn: p.occurred_on,
      merchant: p.merchant ?? null,
    });
  }
  return out;
}

/** Puertos que la ruta implementa con service-role. */
export interface WalletDeps {
  /** Token NO revocado por su sha256, o null. */
  buscarToken(tokenHash: string): Promise<WalletToken | null>;
  /** Marca last_used_at. Best-effort. */
  tocarToken(tokenId: string): Promise<void>;
  /** Rate-limit por token (Upstash). true = puede seguir. */
  dentroDelLimite(tokenId: string): Promise<boolean>;
  /** ¿El plan efectivo incluye la ingesta (igual que email_ingest)? null = no se supo. */
  puedeIngerir(userId: string): Promise<boolean | null>;
  ajustes(userId: string): Promise<WalletAjustes | null>;
  /** Hay ya una transacción o propuesta del hogar con esta referencia (reintento del atajo). */
  existeReferencia(userId: string, externalRef: string): Promise<boolean>;
  /** Gastos del hogar (transacciones + propuestas pendientes) entre dos fechas que NO
   *  vinieron de Wallet (ver `movimientosComparables`). */
  movimientosDelHogar(userId: string, desde: string, hasta: string): Promise<Movimiento[]>;
  /** Regla de comercio con sobre, o null. */
  reglaPara(userId: string, merchant: string): Promise<WalletRegla | null>;
  crearTransaccion(userId: string, pago: PagoWallet, regla: WalletRegla): Promise<{ id: string }>;
  /** Inserta la propuesta pendiente. "duplicado" si chocó con el único (cuenta, external_ref). */
  crearPropuesta(userId: string, pago: PagoWallet): Promise<{ id: string } | "duplicado">;
  /** Comercios de los pagos SIN MONTO de esta persona creados desde `desdeISO`. */
  comerciosSinMonto(userId: string, desdeISO: string): Promise<string[]>;
  /** Comercios de los avisos del banco del hogar creados desde `desdeISO` que siguen siendo un
   *  gasto por su cuenta (ni unidos a otro pago ni descartados), con fecha de compra en `fechas`:
   *  un correo viejo reenviado recién no es este pago. */
  comerciosDeAvisosSueltos(
    userId: string,
    desdeISO: string,
    fechas: { desde: string; hasta: string },
  ): Promise<string[]>;
  /** ¿El hogar recibió algún aviso del banco por correo desde `desdeISO`? */
  recibeAvisosDelBanco(userId: string, desdeISO: string): Promise<boolean>;
  /** Anota el pago sin monto (status 'sin_monto'). "duplicado" si chocó con el único. */
  anotarSinMonto(userId: string, pago: PagoSinMonto): Promise<{ id: string } | "duplicado">;
  /** Para los fallos que no se le devuelven como error al teléfono. Nunca con comercio ni monto. */
  log: { warn(msg: string, meta?: Record<string, unknown>): void };
  appUrl: string | null;
  ahora(): Date;
}

const r = (
  status: number,
  estado: WalletEstado,
  mensaje: string,
  url?: string,
): WalletRespuesta => ({
  status,
  body: url ? { estado, mensaje, url } : { estado, mensaje },
});

const MSG_ERROR = "No pudimos registrar el pago ahora. Probá de nuevo más tarde.";
/** Los campos van sin comillas: en español no está confirmado cómo se llaman (Monto, Importe…). */
const MSG_RELLENO =
  "El atajo mandó el nombre del campo en vez del pago y no anotamos nada. En Atajos, elegí el comercio y el monto desde «Entrada del atajo», tipo Transacción.";

/** El cuerpo sin los textos de relleno: cada uno vale como un campo que no llegó. */
function sinRelleno(body: WalletBody): WalletBody {
  const limpio = { ...body };
  for (const campo of Object.keys(limpio) as Array<keyof WalletBody>) {
    if (esTextoDeRelleno(limpio[campo])) delete limpio[campo];
  }
  return limpio;
}

/** Fecha del pago: la que manda el atajo si se puede leer (ISO 8601), si no ahora. */
export function fechaDelPago(fecha: string | undefined, ahora: Date): Date {
  if (!fecha) return ahora;
  const t = Date.parse(fecha);
  return Number.isNaN(t) ? ahora : new Date(t);
}

/** Últimos 4 dígitos del nombre de la tarjeta ("BAC Visa •• 1234"), si los trae. */
export function ultimos4(tarjeta: string | null | undefined): string | null {
  return tarjeta?.match(/(\d{4})\D*$/)?.[1] ?? null;
}

/**
 * Referencia idempotente: el mismo pago reenviado (el atajo reintenta, o la
 * automatización se dispara dos veces) da la misma. Comercio normalizado + monto +
 * moneda + minuto del pago, atado al usuario.
 */
export function referenciaWallet(
  userId: string,
  merchant: string | null,
  amount: number,
  currency: string,
  cuando: Date,
): string {
  const minuto = new Date(Math.floor(cuando.getTime() / 60_000) * 60_000).toISOString();
  const clave = [
    userId,
    normalizarComercio(merchant ?? ""),
    amount.toFixed(2),
    currency,
    minuto,
  ].join("|");
  return "wallet:" + createHash("sha256").update(clave).digest("hex").slice(0, 32);
}

/** El disparador de Wallet a veces corre dos veces por el mismo pago. */
const REPETIDO_MS = 2 * 60_000;
/** El correo del banco puede ganarle al aviso de Wallet, pero por poco. */
const AVISO_RECIENTE_MS = 30 * 60_000;
/** Con un aviso en este plazo se da por conectado el correo del banco. */
const CORREO_CONECTADO_MS = 30 * 24 * 60 * 60_000;
/** Ocupa el lugar de la moneda en la referencia de un pago sin monto: no puede chocar con la de
 *  un pago con monto. */
const MARCA_SIN_MONTO = "SIN-MONTO";

const urlTransacciones = (appUrl: string | null): string | undefined =>
  appUrl ? `${appUrl.replace(/\/$/, "")}/m/transacciones` : undefined;

/** "₡5.000" / "$12.34": decimales solo si el monto los tiene. */
export function montoLegible(amount: number, currency: string): string {
  return formatMoney(amount, currency, Number.isInteger(amount) ? 0 : 2);
}

/**
 * El pago trae comercio pero no importe. Se anota aparte (no entra a «Por revisar») y espera al
 * aviso del banco o a que la persona escriba el monto. Nunca termina en error: si no se pudo
 * anotar, se le dice que lo registre a mano.
 */
async function anotarPagoSinMonto(
  userId: string,
  pago: PagoSinMonto,
  deps: WalletDeps,
): Promise<WalletRespuesta> {
  const ahora = deps.ahora().getTime();
  const desde = (ms: number) => new Date(ahora - ms).toISOString();
  const esEsteComercio = (otro: string) => comercioParecido(otro, pago.merchant);
  const yaAnotado = r(200, "duplicado", `Ya anotamos tu pago en ${pago.merchant}.`);

  try {
    const repetidos = await deps.comerciosSinMonto(userId, desde(REPETIDO_MS));
    if (repetidos.some(esEsteComercio)) return yaAnotado;

    const avisos = await deps.comerciosDeAvisosSueltos(
      userId,
      desde(AVISO_RECIENTE_MS),
      ventanaDeFechas([pago])!,
    );
    if (avisos.some(esEsteComercio)) {
      return r(
        200,
        "duplicado",
        `Ya teníamos este pago en ${pago.merchant} por el correo de tu banco.`,
      );
    }

    if ((await deps.anotarSinMonto(userId, pago)) === "duplicado") return yaAnotado;
  } catch (err) {
    deps.log.warn("wallet-ingest: no se pudo anotar un pago sin monto", {
      message: err instanceof Error ? err.message : "?",
    });
    return r(
      200,
      "sin-monto",
      `No pudimos anotar tu pago en ${pago.merchant}. Registralo en CARTERA+.`,
    );
  }

  // El pago ya quedó anotado: si esta lectura falla, solo cambia el texto.
  const conCorreo = await deps
    .recibeAvisosDelBanco(userId, desde(CORREO_CONECTADO_MS))
    .catch(() => false);
  return r(
    200,
    "monto-pendiente",
    conCorreo
      ? `Anotamos tu pago en ${pago.merchant}. El monto se completa solo cuando llegue el correo de tu banco.`
      : `Anotamos tu pago en ${pago.merchant}. Falta el monto: abrí CARTERA+ y escribilo.`,
    urlTransacciones(deps.appUrl),
  );
}

export async function procesarPagoWallet(
  authorization: string | null,
  rawBody: unknown,
  deps: WalletDeps,
): Promise<WalletRespuesta> {
  // 1) Identidad: el token del atajo. Nunca se loguea.
  const token = tokenDeAutorizacion(authorization);
  const fila = token ? await deps.buscarToken(hashTokenWallet(token)) : null;
  if (!fila) {
    return r(
      401,
      "no-autorizado",
      "El token del atajo no es válido. Generá uno nuevo en CARTERA+ → Configuración.",
    );
  }
  if (!(await deps.dentroDelLimite(fila.id))) {
    return r(429, "limite", "Llegaron demasiados pagos seguidos. Probá de nuevo en un minuto.");
  }
  await deps.tocarToken(fila.id);
  const userId = fila.userId;

  // 2) Plan y preferencia.
  const plan = await deps.puedeIngerir(userId);
  if (plan === null) return r(503, "error", MSG_ERROR);
  if (!plan) {
    return r(
      200,
      "sin-plan",
      "Tu cuenta no incluye importar pagos de Apple Wallet. Mirá los planes en CARTERA+.",
    );
  }
  const ajustes = await deps.ajustes(userId);
  if (!ajustes) return r(503, "error", MSG_ERROR);
  if (!ajustes.enabled) {
    return r(
      200,
      "desactivado",
      "La importación de Apple Wallet está apagada. Encendela en CARTERA+ → Configuración.",
    );
  }

  // 3) Cuerpo.
  const parsed = walletBodySchema.safeParse(rawBody);
  if (!parsed.success) return r(400, "invalido", "No entendí los datos que mandó el atajo.");
  const body = sinRelleno(parsed.data);
  const monto = parsearMonto(body.monto, ajustes.primaryCurrency);
  const cuando = fechaDelPago(body.fecha, deps.ahora());
  const merchant = body.comercio ?? body.nombre ?? null;
  const comun = {
    occurredOn: todayISOInTz(ajustes.timezone ?? TZ_POR_DEFECTO, cuando),
    walletCard: body.tarjeta ?? null,
    cardLast4: ultimos4(body.tarjeta),
    rawText: JSON.stringify(body),
  };

  if (!monto) {
    const hayComercio = !!merchant && !!normalizarComercio(merchant);
    const { comercio, nombre, monto: montoCrudo } = parsed.data;
    // El atajo está mal armado y no hay de dónde sacar el pago. Con un comercio real es un pago de
    // verdad, aunque el monto sea de relleno: sigue de largo y queda en «Falta el monto».
    if (!hayComercio && [montoCrudo, comercio, nombre].some(esTextoDeRelleno)) {
      return r(200, "sin-monto", MSG_RELLENO);
    }
    // «Probar conexión» o el botón ▶: el atajo corrió sin un pago adentro.
    if (!hayComercio) {
      return r(200, "sin-monto", "No llegó ningún pago en este aviso, así que no anotamos nada.");
    }
    return anotarPagoSinMonto(
      userId,
      {
        ...comun,
        merchant,
        currency: ajustes.primaryCurrency,
        externalRef: referenciaWallet(userId, merchant, 0, MARCA_SIN_MONTO, cuando),
      },
      deps,
    );
  }

  const pago: PagoWallet = {
    ...comun,
    amount: monto.amount,
    currency: monto.currency,
    merchant,
    externalRef: referenciaWallet(userId, merchant, monto.amount, monto.currency, cuando),
  };
  const montoTxt = montoLegible(pago.amount, pago.currency);
  const enComercio = merchant ? ` en ${merchant}` : "";

  try {
    // 4) Idempotencia: el mismo pago reenviado.
    if (await deps.existeReferencia(userId, pago.externalRef)) {
      return r(200, "duplicado", `Ya tenías ${montoTxt}${enComercio}: no lo registré otra vez.`);
    }

    // 5) Conciliación entre fuentes (correo del banco, recibo, a mano) en ±1 día.
    const ventana = ventanaDeFechas([pago])!;
    const existentes = await deps.movimientosDelHogar(userId, ventana.desde, ventana.hasta);
    const cand: Movimiento = {
      id: "wallet-nuevo",
      kind: "gasto",
      amount: pago.amount,
      currency: pago.currency,
      occurredOn: pago.occurredOn,
      merchant: pago.merchant,
    };
    if (buscarCandidato(cand, existentes)) {
      return r(200, "duplicado", `Ya tenías ${montoTxt}${enComercio}: no lo registré otra vez.`);
    }

    // 6) Asociación: regla del comercio + auto-confirmación → transacción.
    const regla = merchant ? await deps.reglaPara(userId, merchant) : null;
    if (regla && ajustes.autoConfirm) {
      await deps.crearTransaccion(userId, pago, regla);
      const sobre = regla.categoryName ? ` → ${regla.categoryName}` : "";
      return r(200, "registrado", `${montoTxt}${enComercio}${sobre}`);
    }

    // 7) Si no, a la bandeja «Por revisar».
    const prop = await deps.crearPropuesta(userId, pago);
    if (prop === "duplicado") {
      return r(200, "duplicado", `Ya tenías ${montoTxt}${enComercio}: no lo registré otra vez.`);
    }
    return r(
      200,
      "por-revisar",
      `Nuevo gasto ${montoTxt}${enComercio}: abrí CARTERA+ y asignalo a un sobre.`,
      urlTransacciones(deps.appUrl),
    );
  } catch {
    return r(500, "error", MSG_ERROR);
  }
}
