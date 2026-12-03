/**
 * «Libre para gastar» — motor puro, sin IO. El titular de Hoy · Panel y la trayectoria de
 * Flujo · Gastos son el MISMO número, así que salen de acá y de ningún otro sitio.
 *
 *   libre_para_gastar = ingreso_esperado_mes − gasto_real_a_hoy − compromisos_pendientes_mes
 *
 * Tres decisiones que no son detalle:
 *
 *   1. **Un compromiso no genera desvío.** El ritmo ideal no es una recta sobre todo el
 *      presupuesto: la parte comprometida (cuotas, aportes, primas, recurrentes) entra en el ideal
 *      el día en que de verdad se paga, y solo la parte VARIABLE se reparte en el mes. Con una
 *      recta, pagar el alquiler el día 1 deja a cualquiera «por encima del ritmo» hasta el 20, y un
 *      veredicto que acusa por cumplir se deja de leer.
 *   2. **El veredicto se resuelve acá**, con sus dos casos borde declarados. La pantalla no decide
 *      el signo ni adivina con un `if` sobre el monto.
 *   3. **«Hoy» llega resuelto.** El motor no mira el reloj: el día del mes lo trae el servicio en
 *      la zona del usuario (en Vercel `new Date().getDate()` es UTC y corre el día).
 */

export type VeredictoLibre =
  "al_ritmo" | "por_encima" | "por_debajo" | "mes_recien_abierto" | "sin_presupuesto";

/** Una obligación del mes que ya tiene línea derivada en el presupuesto. */
export type CompromisoDelMes = {
  id: string;
  nombre: string;
  /** Lo que el mes debe a esta obligación, en la moneda de visualización. */
  monto: number;
};

/** Un gasto que cuenta en el presupuesto, ya convertido a la moneda de visualización. */
export type GastoDelMes = {
  /** Día del mes (1…n). Un gasto fechado después de hoy cuenta como de hoy: ya está registrado. */
  dia: number;
  valor: number;
  /** El compromiso que cubre, si cubre alguno. Sin id = gasto variable. */
  compromisoId?: string | null;
};

/** Un cobro esperado con día conocido. Solo cambia el ritmo si hay al menos dos días distintos. */
export type CobroEsperado = { dia: number; monto: number };

export type EntradaLibreParaGastar = {
  moneda: string;
  diasDelMes: number;
  /** Día de hoy en la zona del usuario (1…diasDelMes). */
  hoy: number;
  ingresoEsperado: number;
  /**
   * Lo que ya entró este mes. Si supera lo esperado, manda: un ingreso extra que ya está en la
   * cuenta es plata libre de verdad, y un titular que no lo ve le dice a alguien que no puede
   * gastar lo que acaba de cobrar. Nunca baja el esperado: que falte por cobrar no lo reduce.
   */
  ingresoReal?: number;
  /** Presupuesto de gasto TOTAL del mes: incluye los compromisos. */
  presupuestoGasto: number;
  compromisos: CompromisoDelMes[];
  gastos: GastoDelMes[];
  cobros?: CobroEsperado[];
};

export type PuntoDeRitmo = {
  dia: number;
  /** Acumulado ideal al cierre de ese día. */
  ideal: number;
  /** Acumulado real al cierre de ese día; `null` en los días que todavía no llegan. */
  real: number | null;
};

export type CompromisoPendiente = {
  id: string;
  nombre: string;
  monto: number;
  pagado: number;
  pendiente: number;
};

export type LibreParaGastar = {
  /** El titular. Puede ser negativo: ya se gastó o comprometió más de lo que entra. */
  monto: number;
  moneda: string;
  /** Los tres términos, para el tooltip de la fórmula. */
  /** Lo esperado del mes, o lo que ya entró si lo superó. */
  ingresoEsperado: number;
  gastoAHoy: number;
  compromisosPendientes: number;
  /** El detalle de lo comprometido: la pantalla lo lista, no lo recalcula. */
  compromisos: CompromisoPendiente[];
  /** Una fila por día del mes. */
  ritmo: PuntoDeRitmo[];
  hoy: number;
  diasDelMes: number;
  veredicto: VeredictoLibre;
  /** Real − ideal al día de hoy. Positivo = se gasta más rápido de lo que pasa el mes. */
  desvio: number;
  /** Lo libre repartido en los días que quedan, contando hoy. 0 si no queda nada libre. */
  porDia: number;
  diasRestantes: number;
};

/** Dentro de esta franja del presupuesto variable, el desvío no se anuncia: es ruido. */
export const TOLERANCIA_RITMO = 0.05;
/** Los primeros días no hay ritmo que juzgar: un gasto del día 1 no es una tendencia. */
export const DIAS_DE_MES_RECIEN_ABIERTO = 2;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function acotar(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/**
 * Qué fracción del presupuesto variable «debería» haberse gastado al cierre de cada día.
 *
 * Sin días de cobro conocidos (o con uno solo) es una recta: cada día pesa lo mismo. Con dos o más,
 * cada cobro financia los días hasta el siguiente —el último da la vuelta y cubre también el
 * arranque del mes— y su peso es su parte del ingreso. Dos quincenas iguales siguen dando una
 * recta; una de 70 % y otra de 30 % no.
 */
export function fraccionIdealPorDia(diasDelMes: number, cobros: CobroEsperado[] = []): number[] {
  const dias = Math.max(1, Math.floor(diasDelMes));
  const porDia = new Map<number, number>();
  for (const c of cobros) {
    if (!(c.monto > 0)) continue;
    const dia = acotar(Math.floor(c.dia), 1, dias);
    porDia.set(dia, (porDia.get(dia) ?? 0) + c.monto);
  }
  const diasDeCobro = [...porDia.keys()].sort((a, b) => a - b);
  const pesoDeCadaDia: number[] = [];

  if (diasDeCobro.length < 2) {
    for (let d = 1; d <= dias; d++) pesoDeCadaDia.push(1 / dias);
  } else {
    const total = diasDeCobro.reduce((s, d) => s + (porDia.get(d) ?? 0), 0);
    // A qué tramo pertenece cada día: al último cobro que ya ocurrió; antes del primero, al
    // último del mes (da la vuelta).
    const tramoDe = (d: number): number => {
      let tramo = diasDeCobro[diasDeCobro.length - 1]!;
      for (const c of diasDeCobro) if (c <= d) tramo = c;
      return tramo;
    };
    const largo = new Map<number, number>();
    for (let d = 1; d <= dias; d++) largo.set(tramoDe(d), (largo.get(tramoDe(d)) ?? 0) + 1);
    for (let d = 1; d <= dias; d++) {
      const t = tramoDe(d);
      pesoDeCadaDia.push((porDia.get(t) ?? 0) / total / (largo.get(t) ?? 1));
    }
  }

  const acumulada: number[] = [];
  let suma = 0;
  for (const p of pesoDeCadaDia) {
    suma += p;
    acumulada.push(suma);
  }
  // El último día cierra en 1 exacto: la suma de flotantes no tiene por qué.
  acumulada[acumulada.length - 1] = 1;
  return acumulada;
}

export function calcularLibreParaGastar(entrada: EntradaLibreParaGastar): LibreParaGastar {
  const dias = Math.max(1, Math.floor(entrada.diasDelMes));
  const hoy = acotar(Math.floor(entrada.hoy), 1, dias);

  const montoDe = new Map<string, number>();
  for (const c of entrada.compromisos) montoDe.set(c.id, Math.max(0, c.monto));

  // Lo gastado por día, separando lo que cubre un compromiso (hasta su monto) de lo variable.
  // Lo que se paga POR ENCIMA de un compromiso —un abono extraordinario— es gasto variable: sale
  // de lo libre, y por eso mueve el ritmo.
  const cubiertoPorDia = new Array<number>(dias + 1).fill(0);
  const totalPorDia = new Array<number>(dias + 1).fill(0);
  const pagado = new Map<string, number>();
  const ordenados = [...entrada.gastos].sort((a, b) => a.dia - b.dia);
  for (const g of ordenados) {
    if (!(g.valor > 0)) continue;
    const dia = acotar(Math.floor(g.dia), 1, hoy);
    totalPorDia[dia]! += g.valor;
    const id = g.compromisoId ?? null;
    if (id && montoDe.has(id)) {
      const ya = pagado.get(id) ?? 0;
      const cubre = Math.min(g.valor, Math.max(0, (montoDe.get(id) ?? 0) - ya));
      pagado.set(id, ya + g.valor);
      cubiertoPorDia[dia]! += cubre;
    }
  }

  const compromisos: CompromisoPendiente[] = entrada.compromisos.map((c) => {
    const monto = Math.max(0, c.monto);
    const p = pagado.get(c.id) ?? 0;
    return {
      id: c.id,
      nombre: c.nombre,
      monto: round2(monto),
      pagado: round2(p),
      pendiente: round2(Math.max(0, monto - p)),
    };
  });
  const totalComprometido = compromisos.reduce((s, c) => s + c.monto, 0);
  const compromisosPendientes = compromisos.reduce((s, c) => s + c.pendiente, 0);
  const gastoAHoy = totalPorDia.reduce((s, v) => s + v, 0);
  const presupuestoVariable = Math.max(0, entrada.presupuestoGasto - totalComprometido);

  const fraccion = fraccionIdealPorDia(dias, entrada.cobros);
  const diasQueFaltan = dias - hoy;
  const ritmo: PuntoDeRitmo[] = [];
  let real = 0;
  let cubierto = 0;
  let cubiertoAHoy = 0;
  for (let d = 1; d <= dias; d++) {
    if (d <= hoy) {
      real += totalPorDia[d]!;
      cubierto += cubiertoPorDia[d]!;
      cubiertoAHoy = cubierto;
    }
    // De hoy en adelante, lo comprometido que falta se reparte en los días que quedan: no se
    // sabe qué día vence cada cosa, pero al cierre del mes tiene que estar todo.
    const comprometidoIdeal =
      d <= hoy
        ? cubierto
        : cubiertoAHoy + compromisosPendientes * ((d - hoy) / Math.max(1, diasQueFaltan));
    ritmo.push({
      dia: d,
      ideal: round2(comprometidoIdeal + presupuestoVariable * fraccion[d - 1]!),
      real: d <= hoy ? round2(real) : null,
    });
  }

  const idealAHoy = cubiertoAHoy + presupuestoVariable * fraccion[hoy - 1]!;
  const desvio = round2(gastoAHoy - idealAHoy);

  let veredicto: VeredictoLibre;
  if (!(entrada.presupuestoGasto > 0)) veredicto = "sin_presupuesto";
  else if (hoy <= DIAS_DE_MES_RECIEN_ABIERTO) veredicto = "mes_recien_abierto";
  else if (Math.abs(desvio) <= presupuestoVariable * TOLERANCIA_RITMO) veredicto = "al_ritmo";
  else veredicto = desvio > 0 ? "por_encima" : "por_debajo";

  const ingreso = Math.max(entrada.ingresoEsperado, entrada.ingresoReal ?? 0);
  const monto = round2(ingreso - gastoAHoy - compromisosPendientes);
  const diasRestantes = dias - hoy + 1;

  return {
    monto,
    moneda: entrada.moneda,
    ingresoEsperado: round2(ingreso),
    gastoAHoy: round2(gastoAHoy),
    compromisosPendientes: round2(compromisosPendientes),
    compromisos,
    ritmo,
    hoy,
    diasDelMes: dias,
    veredicto,
    desvio,
    porDia: monto > 0 ? round2(monto / diasRestantes) : 0,
    diasRestantes,
  };
}

// ---------------------------------------------------------------------------
// De las líneas del presupuesto y los movimientos del mes a la entrada del cálculo
// ---------------------------------------------------------------------------

/** Una línea de GASTO del presupuesto del mes, ya en la moneda de visualización. */
export type LineaDeGasto = {
  id: string;
  nombre: string;
  monto: number;
  categoriaId: string | null;
  /** `source_kind` de la línea. `manual` (o vacío) = sobre variable, no es compromiso. */
  origen: string | null | undefined;
  origenId: string | null | undefined;
};

/** Un movimiento que cuenta en el gasto del mes, ya en la moneda de visualización. */
export type MovimientoDeGasto = {
  dia: number;
  valor: number;
  categoriaId: string | null;
  vinculoTipo: string | null | undefined;
  vinculoId: string | null | undefined;
};

/** Los orígenes que apuntan a una entidad: el pago se reconoce por su vínculo, no por su sobre. */
const ORIGENES_CON_ENTIDAD = new Set(["debt", "goal", "policy"]);

/**
 * Decide qué es un compromiso y qué gasto lo cubre.
 *
 * Un compromiso es una línea DERIVADA del presupuesto (`source_kind` ≠ `manual`): la cuota de una
 * deuda, el aporte a una meta, la prima de una póliza o un recurrente. Las tres primeras se
 * reconocen pagadas por el vínculo del movimiento con su entidad. Un recurrente no tiene entidad:
 * se da por cubierto con el gasto SIN vínculo de su mismo sobre, y por eso los recurrentes de un
 * sobre se juntan en un solo compromiso —dos suscripciones en «Suscripciones» no se pueden
 * distinguir por movimiento, y repartirlas a ojo sería inventar un dato.
 */
export function imputarCompromisos(
  lineas: LineaDeGasto[],
  movimientos: MovimientoDeGasto[],
): { compromisos: CompromisoDelMes[]; gastos: GastoDelMes[] } {
  const porId = new Map<string, CompromisoDelMes>();
  const sumar = (id: string, nombre: string, monto: number) => {
    const previo = porId.get(id);
    if (previo) previo.monto += monto;
    else porId.set(id, { id, nombre, monto });
  };

  for (const l of lineas) {
    const origen = l.origen ?? "manual";
    if (origen === "manual" || !(l.monto > 0)) continue;
    if (ORIGENES_CON_ENTIDAD.has(origen) && l.origenId)
      sumar(`${origen}:${l.origenId}`, l.nombre, l.monto);
    else if (l.categoriaId) sumar(`sobre:${l.categoriaId}`, l.nombre, l.monto);
    else sumar(`linea:${l.id}`, l.nombre, l.monto);
  }

  const gastos: GastoDelMes[] = movimientos.map((m) => {
    const tipo = m.vinculoTipo ?? "none";
    let compromisoId: string | null = null;
    if (tipo !== "none" && m.vinculoId) {
      const id = `${tipo}:${m.vinculoId}`;
      if (porId.has(id)) compromisoId = id;
    } else if (m.categoriaId && porId.has(`sobre:${m.categoriaId}`)) {
      compromisoId = `sobre:${m.categoriaId}`;
    }
    return { dia: m.dia, valor: m.valor, compromisoId };
  });

  return { compromisos: [...porId.values()], gastos };
}
