/**
 * Registrar de `/m` v2 — las reglas de la hoja «Registrar un movimiento». Puro, y sin nada de
 * servidor: lo usa el componente de cliente (`registrar-v2.tsx`).
 *
 * La hoja es la del mockup `Registrar.dc.html`: tres tipos (Gasto · Ingreso · Traslado), el
 * monto con su teclado, tres píldoras con lo que falta decir (sobre, fecha, cuenta) y «Guardar».
 *
 * No hay un guardado nuevo: lo que sale de acá es la carga de las acciones de siempre
 * (`addTransactionAction`, `receivePartialIncomeAction`, `addTransferAction`), que son las que
 * validan y escriben.
 */

export type TipoDeRegistro = "gasto" | "ingreso" | "traslado";

/** Los tres tipos del mockup, en su orden. */
export const TIPOS: readonly { id: TipoDeRegistro; nombre: string }[] = [
  { id: "gasto", nombre: "Gasto" },
  { id: "ingreso", nombre: "Ingreso" },
  { id: "traslado", nombre: "Traslado" },
];

/** Las doce teclas del mockup, en su orden. */
export const TECLAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "000", "0", "←"] as const;
/** Hasta cuántas cifras admite el monto: ₡999.999.999. */
export const CIFRAS_DEL_MONTO = 9;
/** Cuántos días hacia atrás se ofrecen para fechar el movimiento, contando hoy. */
export const DIAS_PARA_ELEGIR = 7;

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const DIA_MS = 86_400_000;
const aFecha = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);

/** Lo que queda escrito tras tocar una tecla: como el mockup, sin ceros a la izquierda. */
export function teclear(monto: string, tecla: string): string {
  if (tecla === "←") return monto.slice(0, -1);
  if (!/^\d+$/.test(tecla)) return monto;
  const nuevo = (monto + tecla).replace(/^0+/, "");
  // Lo que no cabe no se escribe a medias: «000» de más no deja un cero suelto.
  return nuevo.length > CIFRAS_DEL_MONTO ? monto : nuevo;
}

/** «18.400»; «0» si todavía no se escribió nada. */
export function montoALaVista(monto: string): string {
  return monto ? monto.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : "0";
}

/** Cómo se anuncia una tecla: el dibujo de borrar dice «Borrar». */
export function nombreDeTecla(tecla: string): string {
  return tecla === "←" ? "Borrar" : tecla;
}

/** «Hoy», «Ayer» o «16 dic». */
export function rotuloDeFecha(fechaISO: string, hoyISO: string): string {
  const dias = Math.round((aFecha(hoyISO).getTime() - aFecha(fechaISO).getTime()) / DIA_MS);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Ayer";
  const f = aFecha(fechaISO);
  return `${f.getUTCDate()} ${MESES[f.getUTCMonth()]}`;
}

/** Los días que se ofrecen: hoy, ayer y los anteriores con su día de la semana («Mar 16 dic»). */
export function fechasParaElegir(hoyISO: string): { iso: string; rotulo: string }[] {
  return Array.from({ length: DIAS_PARA_ELEGIR }, (_, i) => {
    const f = new Date(aFecha(hoyISO).getTime() - i * DIA_MS);
    const iso = f.toISOString().slice(0, 10);
    return {
      iso,
      rotulo:
        i < 2 ? rotuloDeFecha(iso, hoyISO) : `${DIAS[f.getUTCDay()]} ${rotuloDeFecha(iso, hoyISO)}`,
    };
  });
}

export type SobreParaElegir = {
  id: string;
  nombre: string;
  grupo: string;
  /** El ícono del frasco, para elegir el dibujo de la píldora. */
  icono: string | null;
};

/** Los sobres donde puede caer un gasto, agrupados como en Gastos (los frascos normales). */
export function sobresParaElegir(
  frascos: readonly {
    kind: string;
    name: string;
    icon?: string;
    envelopes?: readonly { id: string; name: string }[];
  }[],
): SobreParaElegir[] {
  return frascos
    .filter((f) => f.kind === "normal")
    .flatMap((f) =>
      (f.envelopes ?? []).map((s) => ({
        id: s.id,
        nombre: s.name,
        grupo: f.name,
        icono: f.icon ?? null,
      })),
    );
}

export type EstadoDeRegistro = {
  tipo: TipoDeRegistro;
  /** Las cifras tecleadas, sin puntos. */
  monto: string;
  /** El día del movimiento. */
  fecha: string;
  /** Gasto: el sobre y la cuenta de la que sale. */
  sobreId: string | null;
  cuentaId: string | null;
  /** Ingreso: la fuente que se recibe. */
  fuenteId: string | null;
  /** Traslado: de qué cuenta a cuál. */
  desdeId: string | null;
  haciaId: string | null;
};

export type CargaDeRegistro =
  | {
      tipo: "gasto";
      carga: {
        kind: "gasto";
        amount: number;
        currency: string;
        occurredOn: string;
        categoryId: string;
        accountId: string | null;
      };
    }
  | { tipo: "ingreso"; carga: { budgetItemId: string; amount: number; date: string } }
  | {
      tipo: "traslado";
      carga: {
        fromAccountId: string;
        toAccountId: string;
        amount: number;
        currency: string;
        occurredOn: string;
      };
    };

/**
 * Lo que se le manda a la acción de siempre, o qué falta para poder guardar. La moneda de un
 * gasto es la principal (la de captura); la de un traslado, la de la cuenta de la que sale.
 */
export function cargaDeRegistro(
  e: EstadoDeRegistro,
  monedas: { principal: string; deLaCuenta: (id: string) => string | null },
): CargaDeRegistro | { falta: string } {
  const amount = Number(e.monto || "0");
  if (!(amount > 0)) return { falta: "Escribí el monto" };
  if (e.tipo === "gasto") {
    if (!e.sobreId) return { falta: "Elegí un sobre" };
    return {
      tipo: "gasto",
      carga: {
        kind: "gasto",
        amount,
        currency: monedas.principal,
        occurredOn: e.fecha,
        categoryId: e.sobreId,
        accountId: e.cuentaId,
      },
    };
  }
  if (e.tipo === "ingreso") {
    if (!e.fuenteId) return { falta: "Elegí de dónde viene" };
    return { tipo: "ingreso", carga: { budgetItemId: e.fuenteId, amount, date: e.fecha } };
  }
  if (!e.desdeId) return { falta: "Elegí de qué cuenta sale" };
  if (!e.haciaId) return { falta: "Elegí a qué cuenta va" };
  if (e.desdeId === e.haciaId) return { falta: "Elegí dos cuentas distintas" };
  return {
    tipo: "traslado",
    carga: {
      fromAccountId: e.desdeId,
      toAccountId: e.haciaId,
      amount,
      currency: monedas.deLaCuenta(e.desdeId) ?? monedas.principal,
      occurredOn: e.fecha,
    },
  };
}

/** «Guardar gasto», «Guardar ingreso», «Guardar traslado». */
export function rotuloDeGuardar(tipo: TipoDeRegistro): string {
  return `Guardar ${tipo}`;
}

/** Lo que dice el aviso cuando se guardó. */
export function avisoDeGuardado(tipo: TipoDeRegistro): string {
  return tipo === "gasto"
    ? "Gasto registrado"
    : tipo === "ingreso"
      ? "Ingreso registrado"
      : "Traslado registrado";
}
