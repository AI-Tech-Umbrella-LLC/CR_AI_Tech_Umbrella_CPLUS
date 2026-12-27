/**
 * Un pago a partir del TEXTO de una notificación del teléfono. Hoy lo manda el atajo de iOS 27; el
 * cuerpo es el mismo para cualquier teléfono.
 *
 * Las mismas apps que avisan un pago también mandan claves, códigos de un solo uso, saldos y
 * promociones. Por eso es estricto: primero se descarta lo que no es un pago y recién después se lee.
 * De lo descartado sale solo el motivo, y de un pago solo sus datos: el texto nunca sale de acá, así que
 * no se puede guardar ni escribir en un registro.
 *
 * PURO, sin IO.
 */
import { z } from "zod";
import { esCompraConTarjeta, SE_CAYO } from "@/lib/ingestion/email/registra-solo";
import { parseNotification } from "@/lib/ingestion/sources";
import {
  deburr,
  detectBank,
  findCardLast4,
  isDeclinedNotification,
  type CrBank,
} from "@/lib/ingestion/sources/common";
import { classify, parseCrGeneric } from "@/lib/ingestion/sources/cr-generic-notification";
import type { Canal } from "@/lib/ingestion/telefono/un-solo-gasto";
import { parsearMonto } from "@/lib/ingestion/wallet/amount";

/** Lo que manda el atajo. Un campo que no llegó, o que no es texto, vale "". */
export interface AvisoDelTelefono {
  app: string;
  titulo: string;
  subtitulo: string;
  texto: string;
  fecha: string;
}

/** Topes de largo. Una notificación de pago es corta: lo que se pasa no es un pago. */
export const TOPES: Record<keyof AvisoDelTelefono, number> = {
  app: 120,
  titulo: 200,
  subtitulo: 200,
  texto: 1000,
  fecha: 64,
};

export type Motivo =
  | "largo"
  | "propia"
  | "codigo"
  | "por-aprobar"
  | "rechazo"
  | "no-es-gasto"
  | "promocion"
  | "sin-pago";

export interface PagoLeido {
  tipo: "pago";
  canal: Exclude<Canal, "toque">;
  amount: number;
  currency: string;
  merchant: string | null;
  /** Tarjeta o banco, como lo dice el aviso. */
  tarjeta: string | null;
  cardLast4: string | null;
  /** La fecha que dice el texto, si dice una. */
  occurredOn: string | null;
  confidence: number;
  /** Salió de un formato conocido. Lo demás espera siempre a la persona. */
  exacta: boolean;
}

export type Lectura = PagoLeido | { tipo: "descartado"; motivo: Motivo } | { tipo: "prueba" };

const cuerpo = z.record(z.string(), z.unknown());
const CLAVES = ["app", "titulo", "subtitulo", "texto"] as const;
/** Con cualquiera de estos campos lleno, es el atajo de Apple Pay de siempre. */
const DE_SIEMPRE = ["comercio", "monto", "nombre"] as const;

/** Marcas invisibles de dirección que iOS mete alrededor de los montos. */
const INVISIBLES = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const comoTexto = (v: unknown): string =>
  typeof v === "string" || typeof v === "number" ? String(v).replace(INVISIBLES, "").trim() : "";

/** El aviso, o null si el cuerpo es el del atajo de siempre (o cualquier otra cosa). */
export function avisoDelTelefono(raw: unknown): AvisoDelTelefono | null {
  const parsed = cuerpo.safeParse(raw);
  if (!parsed.success) return null;
  const b = parsed.data;
  if (!CLAVES.some((k) => k in b) || DE_SIEMPRE.some((k) => comoTexto(b[k]))) return null;
  return {
    app: comoTexto(b.app),
    titulo: comoTexto(b.titulo),
    subtitulo: comoTexto(b.subtitulo),
    texto: comoTexto(b.texto),
    fecha: comoTexto(b.fecha),
  };
}

const plano = (s: string) => deburr(s).toLowerCase().replace(/\s+/g, " ").trim();

// ── Lo que no es un pago ────────────────────────────────────────────────────────────────────────

const MONEDA = "(?:us\\$|usd|crc|eur|₡|¢|\\$|€)";
/** Un solo tipo de separador de miles por número: así «₡25.000 482913» no se traga el código. */
const NUMERO =
  "(?:\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d{1,3}(?:\\s\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)(?!\\d)";
/** Un monto con su moneda, en cualquier orden. */
const MONTO = `(?:${MONEDA}\\s*${NUMERO}|${NUMERO}\\s*(?:${MONEDA}(?!\\s*\\d)|colones|dolares|euros))`;

const HABLA_DE_CODIGO =
  /\b(?:codigos?|claves?|token|otp|pin|contrasenas?|password|passcode|code|verificacion|verification|autenticacion|cvv|cvc|dinamic[ao]|un solo uso|unico uso|one[- ]time)\b/;
/** Pide aprobar algo que todavía no pasó. */
const USA_ESTE_NUMERO =
  /\b(?:use|usa|utilice|utiliza|ingrese|ingresa|digite|digita) (?:\w+ ){0,2}\d{4,}|\b\d{4,8} (?:para|es)\b/;
const POR_APROBAR =
  /\bpara (?:\w+ ){0,2}(?:autoriz|confirm|aprob|valid|verific|complet)|\b(?:pendiente de|esperando|espera de|solicita|necesita) (?:\w+ ){0,2}(?:autoriz|confirm|aprob)|(?<!\ble )(?<!\bte )\b(?:confirma|confirme|autoriza|autorice|aprueba|apruebe|autorizas|aprobas|confirmas) (?:la|esta|tu|su|el|este|una)\b/;
const RECHAZO =
  /\b(?:rechaz|declin|deneg|fallid|insuficient|bloquead)\w*|\bno (?:\w+ )?exitos|\bno (?:fue |se |ha sido |pudo |pudimos )?(?:\w+ )?(?:aprob|autoriz|realiz|proces|complet)/;
const NO_ES_GASTO =
  /\b(?:revers\w*|anul\w*|cancelad\w*|devol\w*|devuelt\w*|reembols\w*|reintegr\w*|refund\w*|retir\w*|withdrawal|cajeros?|atm|ath|efectivo|desembolso|(?:le|te) (?:ha )?(?:envi|transfir|pag)\w*|cuentas? propias?|cuenta propia|entre (?:(?:sus|tus|mis) )?cuentas|mismo titular|pago (?:de |a )?(?:su |tu |la )?tarjeta|abon\w*|deposit\w*|recibi\w*|acredit\w*|ingreso)\b/;
const PROMOCION =
  /\b(?:promo\w*|ofertas?|descuentos?|sorteos?|rifas?|particip\w*|aprovech\w*|gana|gane|ganas|ganar|cashback|preaprobad\w*|tasa cero|sin intereses|canje\w*|beneficios?|(?:paga|pague|compre|lleva|disfrut\w*|obten\w*) (?:tu|tus|su|sus|con|hoy|ya|en)|por cada (?:compra|pago)|compras? (?:minimas?|mayor(?:es)?|superior(?:es)?|desde))\b|\d\s*%/;
/** Cobros por venir, estados de cuenta y pedidos de dinero. */
const POR_VENIR =
  /\b(?:pago minimo|pago de contado|estado de cuenta|fecha de (?:pago|corte)|vence\w*|vencimiento|proximo (?:pago|cobro)|solicitud|cobro pendiente|programad\w*|pendiente)\b/;
const DICE_PAGO =
  /\b(?:compra|compraste|consumo|pagaste|gastaste|pago (?:realizad[oa]|aprobad[oa]|exitoso|en|por|con|de)|transaccion|transferencia|sinpe|cargo|debit[oa]\w*|purchase|charged|spent|paid)\b/;

/** Frases de pie que hablan de claves o de anular sin que el aviso trate de eso: «Nunca comparta su
 *  clave», «Si no reconoce esta compra, llame…». */
const PIE = [
  /[^.!\n]*\b(?:nunca|jamas|no) (?:\w+ ){0,4}?(?:compart|revel|brind|entreg|solicit|pedir|pide|pida|diga)\w*[^.!\n]*/g,
  /¿?\s*\bno (?:la |lo |le )?(?:reconoc|fue|fuiste|hiciste|hizo|realiz)\w*[^?.\n]*\?[^.!\n]*/g,
  /\b(?:si (?:usted |vos )?no|en caso de|ante cualquier|cualquier (?:duda|consulta)|para (?:reportar|anular|cancelar|bloquear))\b[^.!\n]*/g,
];
const sinPie = (t: string) => PIE.reduce((s, re) => s.replace(re, " "), t);

/** El texto sin los números que se sabe qué son: montos, fechas, horas, los dígitos de la tarjeta y los
 *  teléfonos de ayuda. Lo que quede suelto puede ser un código. */
function soloNumerosSueltos(t: string): string {
  return t
    .replace(new RegExp(MONTO, "g"), " ")
    .replace(/\b\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, " ")
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, " ")
    .replace(/[*•·x.]{2,}\s*\d{4}\b/g, " ")
    .replace(/\b(?:terminad[ao]|finalizad?[ao]?|tarjeta)(?: en)?\s*\d{4}\b/g, " ")
    .replace(
      /\b(?:llam\w*|tel\w*|whatsapp|comuni\w*|consult\w*)[^.\n]{0,25}?\d{4}[ -]?\d{4}\b/g,
      " ",
    );
}

function traeCodigoSuelto(t: string): boolean {
  let resto = soloNumerosSueltos(t);
  // «Aut. 000111» es el número de la compra, salvo que el aviso hable de un código.
  if (!/\b(?:codigos?|token|otp|code|passcode|verificacion)\b/.test(t)) {
    resto = resto.replace(
      /\b(?:aut|autorizacion|ref|referencia|comprobante|documento)\b[.:# ]*(?:n[o°]?\.? )?\d+/g,
      " ",
    );
  }
  return (
    /(?<!\d)\d(?:[ -]?\d){3,9}(?!\d)/.test(resto) ||
    /\b(?=[a-z]*\d)(?=\d*[a-z])[a-z0-9]{5,10}\b/.test(resto)
  );
}

/**
 * Por qué este texto no es un pago, o null si puede serlo. Los dos van planos: `t` es el texto entero y
 * `sinComercio`, el mismo sin el nombre del comercio, que puede decir cualquier cosa («DEPOSITO DEMO»).
 * El código se busca siempre en el texto entero.
 */
function porQueNo(t: string, sinComercio: string = t): Motivo | null {
  if (HABLA_DE_CODIGO.test(t) && traeCodigoSuelto(t)) return "codigo";
  if (USA_ESTE_NUMERO.test(soloNumerosSueltos(t))) return "codigo";
  const s = sinPie(sinComercio);
  if (HABLA_DE_CODIGO.test(s)) return "codigo";
  if (POR_APROBAR.test(s)) return "por-aprobar";
  if (isDeclinedNotification(s) || RECHAZO.test(s)) return "rechazo";
  if (SE_CAYO.test(s) || NO_ES_GASTO.test(s)) return "no-es-gasto";
  if (PROMOCION.test(s)) return "promocion";
  if (POR_VENIR.test(s)) return "sin-pago";
  return null;
}

// ── Wallet ──────────────────────────────────────────────────────────────────────────────────────

/** `app` trae el nombre, el identificador o los dos («Wallet com.apple.Passbook»). */
const ES_WALLET = /wallet|passbook|^cartera$|^billetera$/;
const SOLO_MONTO = new RegExp(`^[+-]?\\s*${MONTO}$`);
/** Palabras del nombre de una tarjeta. */
const ES_TARJETA =
  /\b(?:visa|master ?card|amex|american express|tarjeta|card|credito|debito|banco|bank|coope\w*)\b/;

/** «COMERCIO. CIUDAD, PROVINCIA» → «COMERCIO». null si no viene con el lugar. */
export function comercioSinLugar(parte: string): string | null {
  const m = parte.match(/^(.+)[.;]\s+([^.;,]{2,}),\s*([^.;,]{2,})\.?$/);
  const comercio = m?.[1]?.trim();
  return comercio && comercio.length >= 3 ? comercio : null;
}

/** ¿Esto, que está donde va el comercio, es en realidad otra cosa? Un comercio tiene letras, y ninguno
 *  dice cuántos minutos vale un código. */
function noEsUnComercio(parte: string, comercio: string): Motivo | null {
  const t = plano(parte);
  if (HABLA_DE_CODIGO.test(t) && traeCodigoSuelto(t)) return "codigo";
  if (!/[a-z]{3}/.test(plano(comercio)) || /\b(?:valid[oa]|expira|minutos?|compart\w*)\b/.test(t))
    return "codigo";
  if (isDeclinedNotification(t)) return "rechazo";
  return null;
}

const pareceTarjeta = (parte: string) =>
  ES_TARJETA.test(plano(parte)) || detectBank(parte) !== null;

/** «₡2,500.00 con Visa •••• 0000»: el monto y la tarjeta en el mismo renglón. */
const MONTO_CON_TARJETA = new RegExp(
  `^([+-]?\\s*${MONTO})\\s+(?:con|with|usando|using)\\s+(.+)$`,
  "i",
);
/** Una tarjeta y nada más: su nombre y, si los trae, los últimos cuatro dígitos detrás de los puntos o
 *  de «terminada en». Con cualquier otro número ya no lo es: podría ser un código. */
const SOLO_TARJETA =
  /^[a-z][a-z .'-]{1,50}?(\s*(?:[*•·x.]{2,}|\b(?:terminad[ao] en|ending in))\s*\d{4})?\.?$/;

function esSoloTarjeta(parte: string): boolean {
  const forma = plano(parte).match(SOLO_TARJETA);
  return forma !== null && (Boolean(forma[1]) || pareceTarjeta(parte));
}

/** Separa ese renglón en sus dos partes. Si lo que sigue al monto no es una tarjeta, lo deja igual. */
function separarTarjeta(parte: string): string[] {
  const m = parte.match(MONTO_CON_TARJETA);
  const tarjeta = m?.[2]?.trim() ?? "";
  return m && esSoloTarjeta(tarjeta) ? [m[1]!, tarjeta] : [parte];
}

/**
 * Las tres partes de Wallet: banco, comercio con su lugar y monto. No se sabe en qué campo viene cada
 * una, así que se reconocen por su forma. null = no tiene esa forma.
 */
function leerWallet(crudas: string[], esWallet: boolean, moneda: string): Lectura | null {
  const esMonto = (p: string) => SOLO_MONTO.test(plano(p));
  // Solo si es una billetera y el monto no vino en su propio renglón. Ese formato no está comprobado
  // en un teléfono, así que el pago espera a la persona: nunca se registra solo.
  const juntas = esWallet && !crudas.some(esMonto);
  const partes = juntas ? crudas.flatMap(separarTarjeta) : crudas;
  const montos = partes.filter(esMonto);
  if (montos.length !== 1) return null;
  const resto = partes.filter((p) => p !== montos[0]);
  const conLugar = resto.filter((p) => comercioSinLugar(p));
  const lugar = conLugar.length === 1 ? conLugar[0]! : null;
  const otras = resto.filter((p) => p !== lugar);
  // Sin saber qué app es, solo vale la forma completa.
  if (!esWallet && !(lugar && partes.length <= 3 && otras.every(pareceTarjeta))) return null;

  const motivo =
    porQueNo(plano((lugar ? otras : resto).join("\n"))) ??
    (lugar ? noEsUnComercio(lugar, comercioSinLugar(lugar)!) : null);
  if (motivo) return { tipo: "descartado", motivo };
  // Un «+» adelante es plata que vuelve.
  if (montos[0]!.trimStart().startsWith("+")) return { tipo: "descartado", motivo: "no-es-gasto" };
  const monto = parsearMonto(montos[0], moneda);
  if (!monto) return { tipo: "descartado", motivo: "sin-pago" };

  const esTarjeta = juntas ? esSoloTarjeta : pareceTarjeta;
  const tarjetas = otras.filter(esTarjeta);
  const candidatas = otras.filter((p) => !esTarjeta(p));
  const comercio = lugar ? comercioSinLugar(lugar) : (candidatas[0] ?? null);
  // En el formato sin comprobar, lo que quedó como comercio tiene que parecerlo.
  const raro = juntas && comercio ? noEsUnComercio(comercio, comercio) : null;
  if (raro) return { tipo: "descartado", motivo: raro };
  const claro = Boolean(comercio) && (lugar !== null || candidatas.length === 1);
  const tarjeta = tarjetas[0] ?? null;
  return {
    tipo: "pago",
    canal: "notificacion:wallet",
    ...monto,
    merchant: comercio?.slice(0, 160) ?? null,
    tarjeta: tarjeta?.slice(0, 80) ?? null,
    cardLast4: tarjeta?.match(/(\d{4})\D*$/)?.[1] ?? null,
    occurredOn: null,
    confidence: claro ? 0.9 : 0.6,
    exacta: claro && !juntas,
  };
}

// ── App del banco o SMS ─────────────────────────────────────────────────────────────────────────

/** El comercio en mayúsculas, como lo escriben los bancos. Un cajero no es un comercio. */
const EN_COMERCIO =
  /\ben (?!CAJERO|ATM|ATH|EFECTIVO)[A-ZÁÉÍÓÚÑ0-9&'-]+(?![a-záéíóúñ])(?:[. ]+[A-ZÁÉÍÓÚÑ0-9&'-]+(?![a-záéíóúñ]))*/g;
/** El comercio con minúsculas: «en Super Demo por…». */
function comercioEnMinusculas(texto: string): string | null {
  const m = texto.match(
    /\ben (?:el comercio )?([^.,;:?!\n]{3,60}?)(?= (?:por|con|el|a las|usando|fue)\b|[.,;:?!\n]|$)/i,
  );
  const c = m?.[1]?.trim() ?? "";
  const ruido =
    /^(?:su|tu|la|el|los|las|un|una|cuotas|linea|línea|camino|proceso|colones|d[oó]lares|costa rica)\b/i;
  return /[a-záéíóúñ]{3}/i.test(c) && !ruido.test(c) && !/₡|\$/.test(c) ? c : null;
}

/** «Terminada en 4242» no es un comercio. */
const conLetras = (s: string | null) => (s && /[a-záéíóúñ]{2}/i.test(s) ? s : null);

/** Un SMS se reconoce por la app o, si no llegó, porque el título es el número que lo manda. */
const ES_NUMERO = /^\+?\d[\d ()-]{2,}$/;
const ES_SMS = /^(?:mensajes?|messages?|sms)\b|mobilesms/;
/** El saldo que acompaña a una compra no es el monto de la compra. */
const SALDO = new RegExp(
  `\\b(?:saldo|disponible|l[ií]mite)\\b[^.;\\n]{0,40}?${MONTO.replace("dolares", "d[oó]lares")}`,
  "gi",
);

/** Una compra ya hecha, sin vueltas. */
const COMPRA_HECHA =
  /\b(?:pagaste|compraste|gastaste|(?:compra|consumo|pago|transaccion) (?:(?:fue|con tarjeta) )?(?:aprobad|realizad|autorizad|exitos)\w*|(?:compra|consumo) (?:por|de|en))\b/;
/** El texto no dice de qué banco es: el atajo puede mandar el nombre de la app vacío. */
const SIN_NOMBRE: CrBank = { code: "", name: "", domains: [], brands: /$^/ };

function leerBanco(aviso: AvisoDelTelefono): Lectura {
  const nada: Lectura = { tipo: "descartado", motivo: "sin-pago" };
  const todo = [aviso.app, aviso.titulo, aviso.subtitulo, aviso.texto].filter(Boolean).join("\n");
  const propio = [aviso.titulo, aviso.subtitulo, aviso.texto].filter(Boolean).join("\n");
  const motivo = porQueNo(plano(propio), plano(propio.replace(EN_COMERCIO, "en #")));
  if (motivo) return { tipo: "descartado", motivo };
  if (!DICE_PAGO.test(plano(propio))) return nada;
  if (
    ["reverso", "cuentas_propias", "pago_tarjeta", "cajero", "ingreso"].includes(
      classify(deburr(propio)),
    )
  )
    return { tipo: "descartado", motivo: "no-es-gasto" };

  const texto = todo.replace(SALDO, " ");
  const meta = { subject: aviso.titulo };
  const banco = detectBank(todo);
  const leido = banco
    ? parseNotification(texto, meta)[0]
    : COMPRA_HECHA.test(plano(propio))
      ? parseCrGeneric(texto, meta, SIN_NOMBRE)[0]
      : undefined;
  // Sin banco hace falta que diga dónde o con qué tarjeta fue.
  const comercio = leido && (conLetras(leido.merchant) ?? comercioEnMinusculas(propio));
  if (!leido || (!banco && !comercio && !leido.cardLast4)) return nada;
  const exacta = esCompraConTarjeta(leido);
  // La red de cada banco se calibró con correos; en un texto corto lee mejor la general.
  const m = exacta ? leido : (parseCrGeneric(texto, meta, SIN_NOMBRE)[0] ?? leido);
  if (m.kind !== "gasto") return { tipo: "descartado", motivo: "no-es-gasto" };
  if (!(m.amount > 0)) return nada;
  return {
    tipo: "pago",
    canal:
      ES_SMS.test(plano(aviso.app)) || (!aviso.app && ES_NUMERO.test(aviso.titulo))
        ? "notificacion:sms"
        : "notificacion:app",
    amount: Math.round(m.amount * 100) / 100,
    currency: m.currency,
    merchant: (conLetras(m.merchant) ?? comercio)?.slice(0, 160) ?? null,
    tarjeta: banco?.name ?? null,
    cardLast4:
      m.cardLast4 ?? findCardLast4(propio) ?? propio.match(/[•·*]{2,}\s*(\d{4})\b/)?.[1] ?? null,
    occurredOn: m.occurredOn || null,
    confidence: m.confidence,
    exacta,
  };
}

/** Lee el aviso. `moneda` = la principal de la persona, para un monto que venga sin símbolo. */
export function leerNotificacion(aviso: AvisoDelTelefono, moneda: string): Lectura {
  if ((Object.keys(TOPES) as Array<keyof typeof TOPES>).some((k) => aviso[k].length > TOPES[k])) {
    return { tipo: "descartado", motivo: "largo" };
  }
  const app = plano(aviso.app);
  if (/^cartera\+|compoundascend/.test(app)) return { tipo: "descartado", motivo: "propia" };
  const partes = [aviso.titulo, aviso.subtitulo, aviso.texto]
    .flatMap((c) => c.split(/\r?\n/))
    .map((p) => p.trim())
    .filter(Boolean);
  // «Probar conexión» o el botón ▶: el atajo corrió sin una notificación adentro.
  if (partes.length === 0) return { tipo: "prueba" };
  const esWallet = ES_WALLET.test(app);
  if (esWallet || !app) {
    const deWallet = leerWallet(partes, esWallet, moneda);
    if (deWallet) return deWallet;
  }
  return leerBanco(aviso);
}
