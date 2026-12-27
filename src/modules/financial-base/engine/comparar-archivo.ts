/**
 * COMPARAR EL ARCHIVO DEL BANCO con lo que ya está en la app, antes de guardar nada.
 *
 * El criterio de qué es «el mismo movimiento» es el de `conciliar` (la comparación del chat): misma
 * moneda, mismo monto, hasta 3 días y cada registro se usa una sola vez. Acá no se repite esa
 * regla: se le pregunta por una fila a la vez y se decide el ORDEN en que se reparten los registros.
 * Primero el comercio parecido y la fecha más cercana, después el resto; así, si falta uno de dos
 * cargos del mismo monto, el que sale como faltante es el que de verdad falta.
 *
 * Puro y sin "server-only": quien llama trae las filas de la base.
 */
import { comercioParecido, normalizarComercio } from "@/lib/ai/duplicate-guard";
import {
  conciliar,
  diasEntre,
  TOLERANCIA_DIAS,
  type RegistradaLike,
} from "@/lib/ai/statement-reconcile";
import type { StatementRow } from "@/lib/ai/statement-parse";

/** Una fila del archivo, ya validada. */
export type FilaDelArchivo = {
  kind: "ingreso" | "gasto";
  amount: number;
  currency: string;
  occurredOn: string; // YYYY-MM-DD
  description?: string;
};

/** Un pago que llegó solo y espera en «Pagos por guardar». Sin monto, `amount` es null. */
export type PagoEsperando = {
  id: string;
  kind: "ingreso" | "gasto";
  amount: number | null;
  currency: string;
  occurredOn: string;
  merchant: string | null;
};

/** Por qué una fila que no está registrada se muestra sin marcar. */
export type RazonSinMarcar =
  "pago_de_tarjeta" | "traslado" | "devolucion" | "tiene_devolucion" | "traslado_registrado";

export type FilaSinRegistrar = {
  /** Posición en el archivo: con ella se pide agregarla. */
  indice: number;
  fila: FilaDelArchivo;
  /** Cuántas filas iguales trae el archivo (1 = no se repite). */
  veces: number;
};

export type Comparacion = {
  /** Filas del archivo que se entendieron. */
  total: number;
  registradas: number;
  /** Las que faltan, listas para agregar. */
  faltantes: FilaSinRegistrar[];
  /** Las que no están pero no se ofrecen marcadas: decide la persona. */
  porDecidir: (FilaSinRegistrar & { razon: RazonSinMarcar })[];
  /** Cuántas ya llegaron solas y esperan en «Pagos por guardar» (las de `puedeSer` incluidas). */
  esperando: number;
  /** Las que calzan con un pago sin monto: solo por comercio y fecha, así que no es seguro. */
  puedeSer: { fila: FilaDelArchivo; comercio: string }[];
  /** Registrados en los días del archivo que no aparecen en él. Solo se cuentan. */
  fueraDelArchivo: number;
  /** Filas del archivo que no se pudieron leer. */
  sinEntender: number;
  /** Está todo Y se entendieron todas las filas. */
  completa: boolean;
};

const aFilaDeEstado = (f: FilaDelArchivo): StatementRow => ({
  ref: null,
  fecha: f.occurredOn,
  comercio: f.description ?? "",
  monto: f.amount,
  moneda: f.currency,
  tipo: f.kind,
});

/** Lo que hace iguales a dos filas del archivo. */
export function claveDeFila(f: FilaDelArchivo): string {
  return [
    f.kind,
    f.amount.toFixed(2),
    f.currency,
    f.occurredOn,
    normalizarComercio(f.description ?? ""),
  ].join("|");
}

/** Para cada fila, cuántas iguales vienen antes: 0 la primera, 1 la segunda… */
export function repeticiones(filas: FilaDelArchivo[]): number[] {
  const vistas = new Map<string, number>();
  return filas.map((f) => {
    const clave = claveDeFila(f);
    const n = vistas.get(clave) ?? 0;
    vistas.set(clave, n + 1);
    return n;
  });
}

const RE_DEVOLUCION =
  /\b(reversos?|reversion|reversad[oa]|reversa|rev (compra|cargo|trans\w*)|anulacion|anulad[oa]|devolucion(es)?|reintegro|reembolso|contracargo)\b/;
const RE_TRASLADO =
  /\b(cuentas? propias?|entre (sus |mis )?cuentas|transferencia propia|mismo titular|traslado|traspaso)\b/;
// «Pago con tarjeta» es una compra: por eso las palabras del medio son una lista y no cualquiera.
const RE_PAGO_DE_TARJETA =
  /\b((pago|abono) ((de|a|su|la|mi|en|linea|automatico|minimo|total) ){0,4}(tarjeta|tarj|tc|visa|mastercard|amex)|(gracias por )?su pago|pago recibido gracias)\b/;

/** Los mismos tres casos que marca la lectura de los correos del banco, sobre el texto de la fila. */
export function razonPorTexto(descripcion: string | undefined): RazonSinMarcar | null {
  const texto = normalizarComercio(descripcion ?? "");
  if (RE_DEVOLUCION.test(texto)) return "devolucion";
  if (RE_TRASLADO.test(texto)) return "traslado";
  if (RE_PAGO_DE_TARJETA.test(texto)) return "pago_de_tarjeta";
  return null;
}

/** Los registros todavía sin usar, agrupados por monto para no recorrerlos todos en cada fila. */
class Libres {
  private readonly porMonto = new Map<number, Map<string, RegistradaLike>>();

  constructor(registros: RegistradaLike[]) {
    for (const r of registros) {
      const k = Math.round(r.amount);
      const grupo = this.porMonto.get(k) ?? new Map<string, RegistradaLike>();
      grupo.set(r.id, r);
      this.porMonto.set(k, grupo);
    }
  }

  cerca(monto: number): RegistradaLike[] {
    const k = Math.round(monto);
    return [k - 1, k, k + 1].flatMap((n) => [...(this.porMonto.get(n)?.values() ?? [])]);
  }

  usar(r: { id: string; amount: number }): void {
    this.porMonto.get(Math.round(r.amount))?.delete(r.id);
  }

  restantes(): RegistradaLike[] {
    return [...this.porMonto.values()].flatMap((grupo) => [...grupo.values()]);
  }
}

/** Reparte `libres` entre las filas pendientes. Devuelve, por fila, el registro que le tocó. */
function repartir(
  filas: FilaDelArchivo[],
  pendientes: Set<number>,
  libres: Libres,
  soloConComercio: boolean,
): Map<number, string> {
  const encontradas = new Map<number, string>();
  for (let dias = 0; dias <= TOLERANCIA_DIAS; dias++) {
    for (const i of pendientes) {
      const fila = filas[i]!;
      const cercanos = libres.cerca(fila.amount);
      if (cercanos.length === 0) continue;
      const r = conciliar([aFilaDeEstado(fila)], cercanos, dias).filas[0];
      if (r?.estado !== "registrada" || !r.matchId) continue;
      if (soloConComercio && !r.comercioCoincide) continue;
      libres.usar(cercanos.find((c) => c.id === r.matchId)!);
      pendientes.delete(i);
      encontradas.set(i, r.matchId);
    }
  }
  return encontradas;
}

export function compararArchivo(entrada: {
  filas: FilaDelArchivo[];
  /** Todo lo registrado en los días del archivo, con margen antes y después. */
  registrados: RegistradaLike[];
  esperando: PagoEsperando[];
  sinEntender: number;
  /** El id con el que se guardaría cada fila: si ya existe, esa fila se agregó antes desde un
   *  archivo, aunque después le hayan cambiado el monto. */
  ids?: string[];
}): Comparacion {
  const { filas, sinEntender, ids = [] } = entrada;
  // Por fecha, y a igualdad como vienen: con cargos iguales en días seguidos, el primero se queda
  // con el registro más viejo y no le quita el suyo al siguiente.
  const porFecha = filas
    .map((_, i) => i)
    .sort((a, b) => filas[a]!.occurredOn.localeCompare(filas[b]!.occurredOn) || a - b);
  const pendientes = new Set(porFecha);

  const registrados = [...entrada.registrados].sort((a, b) =>
    a.occurredOn.localeCompare(b.occurredOn),
  );
  const movimientos = registrados.filter((r) => r.kind === "gasto" || r.kind === "ingreso");
  const traslados = registrados.filter((r) => r.kind === "transferencia");

  let registradas = 0;
  const porId = new Map(movimientos.map((m) => [m.id, m]));
  const libres = new Libres(movimientos);
  for (const i of porFecha) {
    const ya = porId.get(ids[i] ?? "");
    if (!ya) continue;
    libres.usar(ya);
    pendientes.delete(i);
    registradas++;
  }

  const enEspera = new Libres(
    entrada.esperando.flatMap((p) =>
      p.amount === null
        ? []
        : [{ ...p, amount: p.amount, merchantOrSource: p.merchant, description: null }],
    ),
  );
  let esperando = 0;
  for (const soloConComercio of [true, false]) {
    registradas += repartir(filas, pendientes, libres, soloConComercio).size;
    esperando += repartir(filas, pendientes, enEspera, soloConComercio).size;
  }

  // Un movimiento que se dividió en la app son varios registros del mismo comercio y día: se busca
  // la fila por la suma.
  const partes = new Map<string, RegistradaLike[]>();
  for (const r of libres.restantes()) {
    if (!r.merchantOrSource) continue;
    const clave = [r.kind, r.currency, r.occurredOn, r.merchantOrSource].join("|");
    partes.set(clave, [...(partes.get(clave) ?? []), r]);
  }
  const divididos = new Map(
    [...partes]
      .filter(([, grupo]) => grupo.length > 1)
      .map(([id, grupo]) => [id, { grupo, suma: grupo.reduce((a, r) => a + r.amount, 0) }]),
  );
  const sumas = new Libres(
    [...divididos].map(([id, { grupo, suma }]) => ({ ...grupo[0]!, id, amount: suma })),
  );
  for (const id of repartir(filas, pendientes, sumas, true).values()) {
    for (const r of divididos.get(id)!.grupo) libres.usar(r);
    registradas++;
  }

  // Un pago sin monto solo se reconoce por el comercio y la fecha.
  const puedeSer: Comparacion["puedeSer"] = [];
  const sinMonto = entrada.esperando.filter((p) => p.amount === null && p.merchant);
  for (const i of pendientes) {
    const fila = filas[i]!;
    const pago = sinMonto
      .filter(
        (p) =>
          p.kind === fila.kind &&
          diasEntre(p.occurredOn, fila.occurredOn) <= TOLERANCIA_DIAS &&
          comercioParecido(p.merchant!, fila.description ?? ""),
      )
      .sort(
        (a, b) =>
          diasEntre(a.occurredOn, fila.occurredOn) - diasEntre(b.occurredOn, fila.occurredOn),
      )[0];
    if (!pago) continue;
    sinMonto.splice(sinMonto.indexOf(pago), 1);
    pendientes.delete(i);
    puedeSer.push({ fila, comercio: pago.merchant! });
    esperando++;
  }

  // Un traslado entre cuentas no tiene signo en la app; en el archivo sale o entra. Si la fila dice
  // que es un traslado o un pago de tarjeta, está registrado; si no lo dice, se pregunta.
  const razones = new Map<number, RazonSinMarcar>();
  for (const i of pendientes) {
    const razon = razonPorTexto(filas[i]!.description);
    if (razon) razones.set(i, razon);
  }
  const usados = new Set<string>();
  for (const kind of ["gasto", "ingreso"] as const) {
    const libresDeTraslado = new Libres(
      traslados.filter((t) => !usados.has(t.id)).map((t) => ({ ...t, kind })),
    );
    const delTipo = new Set([...pendientes].filter((i) => filas[i]!.kind === kind));
    const conTexto = new Set(
      [...delTipo].filter((i) => {
        const razon = razones.get(i);
        return razon === "traslado" || razon === "pago_de_tarjeta";
      }),
    );
    for (const [i, id] of repartir(filas, conTexto, libresDeTraslado, false)) {
      usados.add(id);
      pendientes.delete(i);
      razones.delete(i);
      delTipo.delete(i);
      registradas++;
    }
    const sinTexto = new Set([...delTipo].filter((i) => !razones.has(i)));
    for (const i of repartir(filas, sinTexto, libresDeTraslado, false).keys())
      razones.set(i, "traslado_registrado");
  }

  // El cargo que se devolvió: agregarlo sin su devolución inflaría el gasto. Van juntos, sin marcar.
  for (const [d, razon] of [...razones]) {
    if (razon !== "devolucion") continue;
    const devolucion = filas[d]!;
    const cargos = [...pendientes].filter((i) => {
      const f = filas[i]!;
      return (
        !razones.has(i) &&
        f.kind !== devolucion.kind &&
        f.currency === devolucion.currency &&
        Math.round(f.amount * 100) === Math.round(devolucion.amount * 100) &&
        f.occurredOn <= devolucion.occurredOn
      );
    });
    const cargo =
      cargos
        .filter((i) => comercioParecido(filas[i]!.description ?? "", devolucion.description ?? ""))
        .at(-1) ?? (cargos.length === 1 ? cargos[0] : undefined);
    if (cargo !== undefined) razones.set(cargo, "tiene_devolucion");
  }

  const veces = new Map<string, number>();
  for (const f of filas) veces.set(claveDeFila(f), (veces.get(claveDeFila(f)) ?? 0) + 1);
  const faltantes: FilaSinRegistrar[] = [];
  const porDecidir: Comparacion["porDecidir"] = [];
  for (const indice of pendientes) {
    const fila = filas[indice]!;
    const item = { indice, fila, veces: veces.get(claveDeFila(fila))! };
    const razon = razones.get(indice);
    if (razon) porDecidir.push({ ...item, razon });
    else faltantes.push(item);
  }

  const desde = filas[porFecha[0] ?? -1]?.occurredOn ?? "";
  const hasta = filas[porFecha.at(-1) ?? -1]?.occurredOn ?? "";
  const fueraDelArchivo = libres
    .restantes()
    .filter((r) => r.occurredOn >= desde && r.occurredOn <= hasta).length;

  return {
    total: filas.length,
    registradas,
    faltantes,
    porDecidir,
    esperando,
    puedeSer,
    fueraDelArchivo,
    sinEntender,
    completa: filas.length > 0 && registradas === filas.length && sinEntender === 0,
  };
}
