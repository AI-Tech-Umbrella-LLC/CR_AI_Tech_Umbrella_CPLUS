/**
 * Los pagos que llegaron solos y esperan a la persona, en `/m` v2: la tarjeta de Hoy, el grupo de
 * Flujo · Transacciones y la hoja que los guarda. Todo lo que se lee, y qué se le manda a cada
 * acción de siempre, se decide acá. Puro: lo usan el servidor (para armarlos) y el navegador.
 */
import type { EstadoDePago } from "@/lib/ingestion/dudas";
import { origenDeLoPendiente } from "@/modules/financial-base/engine/origen-del-gasto";
import { importeExacto } from "@/modules/financial-base/engine/por-revisar";
import { ofreceRecordar } from "@/modules/financial-base/engine/recordar-comercio";
import type {
  PagosPorRevisar,
  PendingProposalView,
} from "@/modules/financial-base/services/ingest-proposals-view";

import type { SobreAsignable } from "./flujo-transacciones-datos";
import {
  pasaElFiltro,
  rotuloDelDia,
  sinAcentos,
  type FiltroDeMovimientos,
} from "./flujo-transacciones-v2";

/**
 * Algo que hay que contestar antes de guardar: si ese pago es el mismo que otro que ya está. O es
 * un movimiento ya registrado que se le parece, o es un aviso del banco y un pago de Apple Pay que
 * podrían ser la misma compra.
 */
export type DudaDelPago = {
  /** La misma en los dos lados de la pregunta: contestar en uno la contesta en el otro. */
  clave: string;
  pregunta: string;
  /** El botón que dice que no: «No, son dos» o «No, es otro». */
  no: string;
  con:
    | { tipo: "movimiento"; movimientoId: string }
    | { tipo: "apple-pay"; avisoId: string; pagoId: string; estado: EstadoDePago };
};

export type PagoPorRevisar = {
  id: string;
  tipo: "gasto" | "ingreso";
  /** null: llegó sin monto. */
  monto: number | null;
  moneda: string;
  /** «₡12.345»; null si falta el monto. */
  importe: string | null;
  comercio: string | null;
  /** El comercio o, si no vino, qué es. */
  titulo: string;
  /** YYYY-MM-DD. */
  fecha: string;
  /** «Hoy», «Ayer, 3:37 p. m.», «Jue 18 dic». */
  cuando: string;
  /** «Apple Pay», «Notificación del teléfono», «Correo de BAC». */
  llego: string;
  tarjeta: string | null;
  marca: "Falta el sobre" | "Falta el monto";
  /** Se ofrece recordar el comercio para la próxima: la regla de las bandejas (`ofreceRecordar`). */
  recordable: boolean;
  /** El sobre que ya se usó en ese comercio, si hay. */
  sugeridoId: string | null;
  /** El correo no se leyó con seguridad: vale mirar el monto antes de guardar. */
  montoDudoso: boolean;
  dudas: DudaDelPago[];
};

/** Un sobre para elegir en la hoja. */
export type SobreDelPago = SobreAsignable & {
  /** Lo usa este hogar (favorito, propio o con plata este mes); los demás van detrás de «Ver todos». */
  propio: boolean;
};

/** Por debajo de esto la bandeja de la web ya pide «verificar». */
const CONFIANZA_BAJA = 0.7;

const MES_CORTO = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

function diasEntre(desde: string, hasta: string): number {
  return Math.round(
    (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000,
  );
}

/** «Hoy, 3:37 p. m.», «Ayer», «Jue 18 dic»; con el año si no es este. */
export function cuandoFue(fecha: string, hoyISO: string, hora?: string | null): string {
  const hace = diasEntre(fecha, hoyISO);
  const [a, m] = fecha.split("-");
  const dia =
    hace === 0
      ? "Hoy"
      : hace === 1
        ? "Ayer"
        : `${rotuloDelDia(fecha, hoyISO)} ${MES_CORTO[Number(m) - 1]}${
            a === hoyISO.slice(0, 4) ? "" : ` ${a}`
          }`;
  return hora ? `${dia}, ${hora}` : dia;
}

/** «el 18 dic» para el medio de una frase; hoy y ayer se dicen así. */
function enQueDia(fecha: string, hoyISO: string): string {
  const cuando = cuandoFue(fecha, hoyISO);
  return cuando === "Hoy" || cuando === "Ayer"
    ? cuando.toLowerCase()
    : `el ${cuando.slice(cuando.indexOf(" ") + 1)}`;
}

/** La misma en los dos lados. Lleva los dos: si llega otro pago parecido, se vuelve a preguntar. */
export function claveDeApplePay(avisoId: string, pagoId: string): string {
  return `${avisoId}:${pagoId}`;
}

function dudaDe(
  p: PendingProposalView,
  con: PendingProposalView["possibleDuplicate"],
  hoyISO: string,
): DudaDelPago | null {
  if (!con) return null;
  const dia = enQueDia(con.occurredOn, hoyISO);
  if (con.duda) {
    const donde = con.description ? ` en ${con.description}` : "";
    const quien = con.porNotificacion ? "Tu teléfono" : "Apple Pay";
    return {
      clave: claveDeApplePay(p.id, con.duda.pagoId),
      pregunta:
        con.amount === null
          ? `${quien} nos avisó de uno${donde} ${dia}, sin monto.`
          : `${quien} nos avisó de uno${donde} por ${importeExacto(con.amount, con.currency)}, ${dia}.`,
      no: "No, son dos",
      con: {
        tipo: "apple-pay",
        avisoId: p.id,
        pagoId: con.duda.pagoId,
        estado: con.duda.estado,
      },
    };
  }
  return {
    clave: `${p.id}:${con.transactionId}`,
    pregunta: `Ya registraste ${con.description} por ${importeExacto(con.amount, con.currency)}, ${dia}.`,
    no: "No, es otro",
    con: { tipo: "movimiento", movimientoId: con.transactionId },
  };
}

/** Quién avisó de esto: el correo del banco, el toque de Apple Pay o una notificación. */
function quienAviso(aviso: PendingProposalView): string {
  if (aviso.sourceKind !== "apple_wallet") return "Tu banco";
  return !aviso.llegoPor || aviso.llegoPor.includes("toque") ? "Apple Pay" : "Tu teléfono";
}

/** La misma duda vista desde el pago: ahí el que avisó es el otro. */
function dudaDesdeElPago(
  aviso: PendingProposalView,
  duda: DudaDelPago,
  hoyISO: string,
): DudaDelPago {
  const donde = aviso.merchant ? ` en ${aviso.merchant}` : "";
  return {
    ...duda,
    pregunta: `${quienAviso(aviso)} nos avisó de uno${donde} por ${importeExacto(aviso.amount, aviso.currency)}, ${enQueDia(aviso.occurredOn, hoyISO)}.`,
  };
}

/** Los pagos como los muestra `/m`, del más reciente al más viejo. */
export function pagosPorRevisarV2(
  lectura: PagosPorRevisar,
  hoyISO: string,
  sugerir: (comercio: string) => string | null,
): PagoPorRevisar[] {
  const { proposals, sinMonto } = lectura;
  /** Lo que se pregunta en cada pago de Apple Pay por culpa de un aviso del banco. */
  const desdeElAviso = new Map<string, DudaDelPago[]>();
  const propias = new Map<string, DudaDelPago[]>();
  for (const p of proposals) {
    const suyas = [p.possibleDuplicate, p.otraDuda].flatMap((con) => dudaDe(p, con, hoyISO) ?? []);
    propias.set(p.id, suyas);
    for (const duda of suyas) {
      if (duda.con.tipo !== "apple-pay") continue;
      const { pagoId } = duda.con;
      desdeElAviso.set(pagoId, [
        ...(desdeElAviso.get(pagoId) ?? []),
        dudaDesdeElPago(p, duda, hoyISO),
      ]);
    }
  }

  const conMonto = proposals.map((p) => {
    const esGasto = p.kind === "gasto";
    const pago: PagoPorRevisar = {
      id: p.id,
      tipo: p.kind,
      monto: p.amount,
      moneda: p.currency,
      importe: importeExacto(p.amount, p.currency),
      comercio: p.merchant,
      titulo: p.merchant?.trim() || (esGasto ? "Pago" : "Ingreso"),
      fecha: p.occurredOn,
      cuando: cuandoFue(p.occurredOn, hoyISO),
      llego: origenDeLoPendiente(p.sourceKind, p.bankCode, p.llegoPor),
      tarjeta: p.cardLabel,
      marca: "Falta el sobre",
      recordable: ofreceRecordar(p, "sobre"),
      sugeridoId: esGasto && p.merchant ? sugerir(p.merchant) : null,
      montoDudoso: p.confidence < CONFIANZA_BAJA,
      dudas: [...(propias.get(p.id) ?? []), ...(desdeElAviso.get(p.id) ?? [])],
    };
    return { pago, creado: p.creado ?? "" };
  });
  const sin = sinMonto.map((p) => {
    const pago: PagoPorRevisar = {
      id: p.id,
      tipo: "gasto",
      monto: null,
      moneda: p.currency,
      importe: null,
      comercio: p.merchant,
      titulo: p.merchant?.trim() || "Pago",
      fecha: p.occurredOn,
      cuando: cuandoFue(p.occurredOn, hoyISO, p.hora),
      llego: "Apple Pay",
      tarjeta: null,
      marca: "Falta el monto",
      recordable: Boolean(p.merchant),
      sugeridoId: p.merchant ? sugerir(p.merchant) : null,
      montoDudoso: false,
      dudas: desdeElAviso.get(p.id) ?? [],
    };
    return { pago, creado: p.creado ?? "" };
  });

  return [...conMonto, ...sin]
    .sort((a, b) =>
      a.pago.fecha !== b.pago.fecha
        ? a.pago.fecha < b.pago.fecha
          ? 1
          : -1
        : a.creado < b.creado
          ? 1
          : a.creado > b.creado
            ? -1
            : 0,
    )
    .map((x) => x.pago);
}

/** «Un pago por guardar», «3 pagos por guardar»; solo ingresos, «2 ingresos por guardar». */
export function cuantosEsperan(pagos: readonly Pick<PagoPorRevisar, "tipo">[]): string {
  const n = pagos.length;
  const que = n > 0 && pagos.every((p) => p.tipo === "ingreso") ? "ingreso" : "pago";
  return n === 1 ? `Un ${que} por guardar` : `${n} ${que}s por guardar`;
}

/** ¿El pago pasa el buscador y las píldoras de Transacciones? Con la misma regla que las filas. */
export function pasaElPago(
  pago: PagoPorRevisar,
  criterio: { filtro: FiltroDeMovimientos; texto: string },
): boolean {
  return pasaElFiltro(
    {
      tipo: pago.tipo,
      sinSobre: true,
      busqueda: sinAcentos(`${pago.titulo} ${pago.marca} ${pago.llego}`),
      cifras: pago.monto === null ? "" : String(Math.round(pago.monto)),
    },
    criterio,
  );
}

export type GrupoDeSobres = { titulo: string | null; sobres: SobreDelPago[] };

/**
 * Los sobres para tocar: el sugerido primero, después los de la casa por frasco. Con `todos`,
 * también los que el hogar todavía no usa. Si la casa no tiene ninguno propio, se ven todos.
 */
export function sobresParaTocar(
  sobres: readonly SobreDelPago[],
  pago: Pick<PagoPorRevisar, "tipo" | "sugeridoId">,
  todos: boolean,
): { grupos: GrupoDeSobres[]; hayMas: boolean } {
  const sirven = sobres.filter((s) => s.para === "ambos" || s.para === pago.tipo);
  const propios = sirven.filter((s) => s.propio);
  const aLaVista = todos || propios.length === 0 ? sirven : propios;
  const sugerido = sirven.find((s) => s.id === pago.sugeridoId);

  const grupos: GrupoDeSobres[] = sugerido ? [{ titulo: "Sugerido", sobres: [sugerido] }] : [];
  for (const s of aLaVista) {
    if (s.id === sugerido?.id) continue;
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.titulo === s.frasco) ultimo.sobres.push(s);
    else grupos.push({ titulo: s.frasco, sobres: [s] });
  }
  return { grupos, hayMas: aLaVista.length < sirven.length };
}

/** Lo que la persona lleva puesto en la hoja. */
export type BorradorDelPago = {
  /** undefined: el campo está vacío o no se entiende. */
  monto: number | undefined;
  moneda: string;
  fecha: string;
  comercio: string;
  nota: string;
  sobreId: string | null;
  recordar: boolean;
};

export function borradorDe(pago: PagoPorRevisar): BorradorDelPago {
  return {
    monto: pago.monto ?? undefined,
    moneda: pago.moneda,
    fecha: pago.fecha,
    comercio: pago.comercio ?? "",
    nota: "",
    sobreId: null,
    recordar: true,
  };
}

/** Lo que se corrige junto con el sobre; solo viaja lo que cambió. */
type Correcciones = {
  occurredOn?: string;
  merchant?: string;
  note?: string;
  categoryId?: string;
  recordarComercio?: true;
};

export type CargaDelPago =
  | { que: "falta"; mensaje: string }
  /** `completarMontoAction(id, monto, moneda, correcciones)`. */
  | { que: "completar"; monto: number; moneda: string; correcciones: Correcciones }
  /** `confirmIngestProposalAction(id, correcciones)`. */
  | { que: "confirmar"; correcciones: Correcciones & { amount?: number; currency?: string } };

function esFecha(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const d = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === texto;
}

/**
 * Qué se le manda a cuál acción al tocar «Guardar gasto», o qué falta. Nunca deja pasar una duda
 * sin contestar ni un gasto sin sobre.
 */
export function cargaDelPago(
  pago: PagoPorRevisar,
  b: BorradorDelPago,
  dudasSinContestar: number,
): CargaDelPago {
  if (dudasSinContestar > 0)
    return { que: "falta", mensaje: "Primero contanos si es el mismo pago." };
  if (b.monto === undefined || !(b.monto > 0))
    return {
      que: "falta",
      mensaje: pago.monto === null ? "Escribí cuánto pagaste." : "Escribí un monto mayor a cero.",
    };
  if (!esFecha(b.fecha)) return { que: "falta", mensaje: "Elegí una fecha válida." };
  if (!b.sobreId) return { que: "falta", mensaje: "Elegí el sobre." };

  const comercio = b.comercio.trim();
  const correcciones: Correcciones = {
    ...(b.fecha !== pago.fecha ? { occurredOn: b.fecha } : {}),
    ...(comercio && comercio !== (pago.comercio ?? "") ? { merchant: comercio } : {}),
    ...(b.nota.trim() ? { note: b.nota.trim() } : {}),
    categoryId: b.sobreId,
    ...(pago.recordable && b.recordar ? { recordarComercio: true as const } : {}),
  };
  if (pago.monto === null)
    return { que: "completar", monto: b.monto, moneda: b.moneda, correcciones };
  return {
    que: "confirmar",
    correcciones: {
      ...(b.monto !== pago.monto ? { amount: b.monto } : {}),
      ...(b.moneda !== pago.moneda ? { currency: b.moneda } : {}),
      ...correcciones,
    },
  };
}
