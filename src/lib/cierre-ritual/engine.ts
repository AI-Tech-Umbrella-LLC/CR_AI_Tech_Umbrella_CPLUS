/**
 * EL RITUAL DE CIERRE DE MES — motor puro. Sin IO y sin `server-only`.
 *
 * Decide de qué mes habla el ritual, qué logros se pueden contar, cuál es el aprendizaje y qué
 * queda por hacer. Las cifras y el veredicto llegan calculados: los pone quien ya los calcula para
 * otra pantalla (`m/lib/cierre-del-mes-datos.ts`). Acá no se redacta otro veredicto.
 *
 * Una regla gobierna los textos: el ritual acompaña, no regaña. Cuenta hechos, nunca inventa un
 * logro para completar tres y, con pocos datos, lo dice y termina ahí.
 */
import { formatMoney } from "@/lib/format";
import {
  diaDe,
  enDiasDeCierre,
  nombreMes,
  pendientesDeCierre,
  periodoDe,
  VENTANA_ULTIMO_DIA,
  type PendienteCierre,
} from "@/lib/rhythm/engine";
import { detectarRitmo, RITMO_PESO_MINIMO, type SobrePace } from "@/lib/rhythm/spend-pace";

/** Con menos gastos que estos en el mes no hay de qué sacar un resumen. */
export const MINIMO_DE_GASTOS = 5;
/** Menos días con registro que estos no se cuentan como un logro. */
export const MINIMO_DE_DIAS = 5;
/** Cuántos logros se muestran, como mucho. */
export const LOGROS_A_LA_VISTA = 3;
/** Un sobre importante cuenta desde un 1 % sobre su límite: unos colones de más esperan su turno. */
const MARGEN_DE_EXCESO_PUNTOS = 1;

// ── De qué mes habla ────────────────────────────────────────────────────────

export type MesDelRitual = {
  year: number;
  /** 1-12. */
  month: number;
  /** `true` del día 28 al último del mes; `false` del 1 al 5 (habla del mes que terminó). */
  enCurso: boolean;
};

/**
 * El mes del ritual para un «YYYY-MM-DD» ya resuelto en la zona del perfil, o `null` fuera de sus
 * días. Del 28 al último día, el mes en curso; del 1 al 5, el que acaba de terminar.
 */
export function mesDelRitual(hoyISO: string): MesDelRitual | null {
  const dia = diaDe(hoyISO);
  const { year, month } = periodoDe(hoyISO);
  if (enDiasDeCierre({ dia, year, month })) return { year, month, enCurso: true };
  if (dia < 1 || dia > VENTANA_ULTIMO_DIA || !month) return null;
  return month === 1
    ? { year: year - 1, month: 12, enCurso: false }
    : { year, month: month - 1, enCurso: false };
}

/** «setiembre», como lo escriben las pantallas de `/m` v2. */
export function nombreDelMes(month: number): string {
  return nombreMes(month).replace("septiembre", "setiembre");
}

// ── Lo que entra ────────────────────────────────────────────────────────────

/** Un movimiento del mes. `valor` ya va en la moneda de visualización; `monto`, en la suya. */
export type MovimientoDelRitual = {
  fecha: string;
  esIngreso: boolean;
  /** `false` en una transferencia o un ajuste: mueven plata, pero no son un gasto que anotar. */
  esGasto: boolean;
  /** Un gasto suelto, sin sobre ni vínculo con una meta o una deuda. */
  sinSobre: boolean;
  monto: number;
  moneda: string;
  valor: number;
  vinculo: string | null;
  vinculoId: string | null;
  /** No lo anotó la persona (un gasto fijo, un aviso del banco): no cuenta como día con registro. */
  automatico: boolean;
  /** `false` = un consumo de una meta que ya se contó al aportar. */
  cuentaEnPresupuesto: boolean;
};

/** Un sobre con su límite y su gasto, en la moneda en que se configuró. */
export type SobreDelRitual = SobrePace & {
  /** Lo genera una deuda, una meta o una póliza: su gasto no se compara contra este límite. */
  derivado: boolean;
};

/** Lo gastado en una categoría, en la moneda de visualización y sin pagos vinculados. */
export type GastoPorCategoria = {
  id: string;
  nombre: string;
  valor: number;
  /** Suma algún gasto registrado en otra moneda. */
  convertido?: boolean;
};

/** La cuota de una deuda o el aporte de una meta que el presupuesto de ese mes esperaba. */
export type CompromisoDelMes = { tipo: "debt" | "goal"; id: string };

export type EntradaDelRitual = {
  mes: MesDelRitual;
  moneda: string;
  /**
   * El veredicto que la app ya dice en Hoy o en Flujo · Gastos; `null` si todavía no lo hay (sin
   * presupuesto o sin ingresos): ahí el hecho del mes es lo gastado.
   */
  veredicto: string | null;
  gastado: number;
  presupuesto: number;
  movimientos: MovimientoDelRitual[];
  sobres: SobreDelRitual[];
  gastosDelMes: GastoPorCategoria[];
  /** `null` = el mes anterior no tiene con qué comparar. */
  gastosDelMesAnterior: GastoPorCategoria[] | null;
  /** Las cuotas y los aportes que tocaban ESE mes, según su presupuesto. */
  compromisos: CompromisoDelMes[];
  /** De la ruta de la web, que es la que traen los pendientes, a la de la pantalla que pinta. */
  aRuta: (rutaWeb: string) => string;
};

// ── Lo que sale ─────────────────────────────────────────────────────────────

export type LogroDelMes = {
  id: "aportes" | "deudas" | "sobres" | "dias";
  texto: string;
};

export type AprendizajeDelMes = {
  tipo: "sobre" | "crecimiento" | "ninguno";
  titulo: string;
  detalle: string | null;
  sugerencia: string;
};

export type PendienteDelRitual = Pick<PendienteCierre, "clave" | "texto" | "ruta">;

export type RitualDeCierre =
  | {
      tipo: "completo";
      /** «Cierre de noviembre». */
      titulo: string;
      /** «noviembre». */
      nombreMes: string;
      veredicto: string;
      /** `null` cuando lo gastado ya es el veredicto. */
      gasto: string | null;
      logros: LogroDelMes[];
      aprendizaje: AprendizajeDelMes;
      pendientes: PendienteDelRitual[];
    }
  | {
      tipo: "pocos_datos";
      titulo: string;
      nombreMes: string;
      encabezado: string;
      explicacion: string;
      /** Los movimientos de ese mes, para completarlos. */
      ruta: string;
    };

const contar = (n: number, uno: string, varios: string) => (n === 1 ? uno : `${n} ${varios}`);

// ── 2. Logros ───────────────────────────────────────────────────────────────

/** Los logros reales del mes, el más valioso primero. Si hay uno, sale uno; si no hay, ninguno. */
export function logrosDelMes(
  e: Pick<EntradaDelRitual, "mes" | "moneda" | "movimientos" | "sobres">,
): LogroDelMes[] {
  const logros: LogroDelMes[] = [];

  // Lo apartado es NETO: si se aportó y después se retiró, lo que quedó es la diferencia.
  const deMetas = e.movimientos.filter(
    // Un consumo de la meta ya se contó al aportar; un retiro, en cambio, siempre resta.
    (m) => m.vinculo === "goal" && (m.esIngreso || m.cuentaEnPresupuesto),
  );
  const unaSola = new Set(deMetas.map((m) => m.moneda)).size === 1 ? deMetas[0]!.moneda : null;
  const apartado = deMetas.reduce(
    (s, m) => s + (unaSola ? m.monto : m.valor) * (m.esIngreso ? -1 : 1),
    0,
  );
  // Medio colón se escribiría «₡0»: eso no es un aporte que contar.
  if (apartado >= 1)
    logros.push({
      id: "aportes",
      texto: `Apartaste ${formatMoney(apartado, unaSola ?? e.moneda)} para tus metas y fondos${unaSola ? "" : ", al tipo de cambio de hoy"}`,
    });

  const deudas = new Set(
    e.movimientos
      .filter((m) => m.vinculo === "debt" && m.vinculoId && m.esGasto)
      .map((m) => m.vinculoId),
  ).size;
  if (deudas > 0)
    logros.push({
      id: "deudas",
      texto: `Hiciste pagos a ${contar(deudas, "una deuda", "deudas")}`,
    });

  // Solo sobres con movimiento: no gastar en un sobre puede ser que el gasto no se anotó.
  const usados = e.sobres.filter((s) => !s.derivado && s.budget > 0 && s.spent > 0);
  const dentro = usados.filter((s) => s.spent <= s.budget).length;
  if (dentro > 0 && dentro * 2 >= usados.length) {
    const verbo = e.mes.enCurso
      ? dentro === 1
        ? "va"
        : "van"
      : dentro === 1
        ? "cerró"
        : "cerraron";
    logros.push({
      id: "sobres",
      texto:
        dentro === usados.length
          ? dentro === 1
            ? `El sobre que usaste ${verbo} dentro de su límite`
            : `Los ${dentro} sobres que usaste ${verbo} dentro de su límite`
          : `${dentro} de los ${usados.length} sobres que usaste ${verbo} dentro de su límite`,
    });
  }

  const dias = new Set(e.movimientos.filter((m) => !m.automatico).map((m) => m.fecha)).size;
  if (dias >= MINIMO_DE_DIAS)
    logros.push({ id: "dias", texto: `Anotaste movimientos de ${dias} días del mes` });

  return logros.slice(0, LOGROS_A_LA_VISTA);
}

// ── 3. Aprendizaje ──────────────────────────────────────────────────────────

/**
 * El sobre que más se pasó; si ninguno importante se pasó, el gasto que más creció contra el mes
 * anterior; si tampoco, un sobre chico que se haya pasado; y si no, se dice, sin afirmar más de lo
 * que se comparó.
 */
export function aprendizajeDelMes(
  e: Pick<
    EntradaDelRitual,
    | "mes"
    | "moneda"
    | "sobres"
    | "gastosDelMes"
    | "gastosDelMesAnterior"
    | "gastado"
    | "presupuesto"
  >,
): AprendizajeDelMes {
  const siguiente = nombreDelMes(e.mes.month === 12 ? 1 : e.mes.month + 1);
  const anterior = nombreDelMes(e.mes.month === 1 ? 12 : e.mes.month - 1);
  const sobres = e.sobres.filter((s) => !s.derivado);

  const importante = sobreQueSePaso(sobres, e, siguiente, RITMO_PESO_MINIMO);
  if (importante) return importante;

  const total = e.gastosDelMes.reduce((s, g) => s + g.valor, 0);
  const antes = new Map((e.gastosDelMesAnterior ?? []).map((g) => [g.id, g.valor]));
  const convertidoAntes = new Set(
    (e.gastosDelMesAnterior ?? []).filter((g) => g.convertido).map((g) => g.id),
  );
  const crecio = e.gastosDelMes
    .map((g) => ({ ...g, antes: antes.get(g.id) ?? 0 }))
    // Sin gasto el mes anterior no «creció»: es nuevo, y de eso no hay con qué comparar.
    .filter(
      (g) => g.antes > 0 && g.valor > g.antes && g.valor - g.antes >= total * RITMO_PESO_MINIMO,
    )
    .sort((a, b) => b.valor - b.antes - (a.valor - a.antes))[0];
  if (crecio) {
    const fmt = (n: number) => formatMoney(n, e.moneda);
    return {
      tipo: "crecimiento",
      titulo: `En ${crecio.nombre} ${e.mes.enCurso ? "llevás" : "gastaste"} ${fmt(crecio.valor - crecio.antes)} más que en ${anterior}`,
      detalle: `Pasó de ${fmt(crecio.antes)} a ${fmt(crecio.valor)}${crecio.convertido || convertidoAntes.has(crecio.id) ? ", al tipo de cambio de hoy" : ""}.`,
      sugerencia: `Si fue algo de una sola vez, no hay nada que cambiar. Si se repite, contá con ${fmt(crecio.valor)} para ${crecio.nombre} en ${siguiente}.`,
    };
  }

  const chico = sobreQueSePaso(sobres, e, siguiente, 0);
  if (chico) return chico;

  if (!sobres.some((s) => s.budget > 0))
    return {
      tipo: "ninguno",
      titulo: `En ${nombreDelMes(e.mes.month)} no había límites por sobre`,
      detalle: null,
      sugerencia: `Ponele un límite al sobre en el que más gastás y el cierre de ${siguiente} te va a decir cómo te fue.`,
    };
  return {
    tipo: "ninguno",
    titulo: "Ningún sobre se pasó de su límite",
    detalle: e.gastosDelMesAnterior
      ? `Tampoco hubo un gasto que creciera mucho contra ${anterior}.`
      : null,
    // Con los sobres en regla y el total pasado, lo que sobra salió por fuera de ellos.
    sugerencia:
      e.presupuesto > 0 && e.gastado > e.presupuesto
        ? `El total sí pasó lo presupuestado: hubo gastos por fuera de estos sobres. Dales un lugar en ${siguiente}.`
        : `Para ${siguiente} podés partir del mismo reparto.`,
  };
}

/**
 * El sobre que más se pasó, entre los que pesan al menos `pesoMinimo` del presupuesto. Lo detecta
 * `spend-pace` con el mes completo (transcurrido = 100 %): así su «exceso proyectado» es el exceso
 * real, y su salida «mover» trae el sobre de la misma moneda que tuvo espacio.
 */
function sobreQueSePaso(
  sobres: SobreDelRitual[],
  { mes, moneda }: Pick<EntradaDelRitual, "mes" | "moneda">,
  siguiente: string,
  pesoMinimo: number,
): AprendizajeDelMes | null {
  const detectar = (lista: SobreDelRitual[], peso: number) =>
    detectarRitmo({
      sobres: lista,
      dia: 30,
      diasDelMes: 30,
      currency: moneda,
      margenPuntos: peso > 0 ? MARGEN_DE_EXCESO_PUNTOS : 0,
      pesoMinimo: peso,
    });
  // «El que más» es por monto, como en Flujo · Gastos. Entre monedas se compara con el presupuesto
  // ya convertido (`pesoBudget`); al mostrar, cada uno va en la suya.
  const tasa = new Map(sobres.map((s) => [s.categoryId, (s.pesoBudget ?? s.budget) / s.budget]));
  const enPantalla = (s: { categoryId: string; excesoProyectado: number }) =>
    s.excesoProyectado * (tasa.get(s.categoryId) ?? 1);
  const peor = detectar(sobres, pesoMinimo)
    // Menos de una unidad de la moneda se escribiría «$0 por encima».
    .filter((s) => s.excesoProyectado >= 1)
    .sort((a, b) => enPantalla(b) - enPantalla(a))[0];
  if (!peor) return null;
  const fmt = (n: number) => formatMoney(n, peor.currency);
  // De un sobre sin gasto no se propone sacar: puede ser un pago que no se anotó o que falta hacer.
  const mover = detectar(
    sobres.filter((s) => s.spent > 0),
    0,
  )
    .find((s) => s.categoryId === peor.categoryId)
    ?.salidas.find((s) => s.tipo === "mover");
  return {
    tipo: "sobre",
    titulo: `${peor.path} ${mes.enCurso ? "va" : "cerró"} ${fmt(peor.excesoProyectado)} por encima de su límite`,
    detalle: `${mes.enCurso ? "Llevás" : "Fueron"} ${fmt(peor.spent)} y el sobre tenía ${fmt(peor.budget)}.`,
    sugerencia:
      mover?.tipo === "mover"
        ? `Para ${siguiente}, probá pasarle ${fmt(mover.monto)} desde ${mover.desdePath}, que ${mes.enCurso ? "tiene" : "tuvo"} espacio.`
        : `Si ese gasto se repite, subí el límite a ${fmt(peor.spent)} para ${siguiente}.`,
  };
}

// ── 4. Lo que sigue ─────────────────────────────────────────────────────────

/**
 * Los conteos que pide `pendientesDeCierre`, sobre lo que tocaba ESE mes. No son los de
 * `getConteosCierre`, que compara con las metas y deudas de hoy: del 1 al 5 le pediría a noviembre
 * la cuota de una deuda creada en diciembre.
 */
export function conteosDelRitual(
  e: Pick<EntradaDelRitual, "movimientos" | "sobres" | "compromisos">,
): Parameters<typeof pendientesDeCierre>[0] {
  const hechos = new Set(
    e.movimientos
      // Gastar desde una meta no es aportarle.
      .filter((m) => m.esGasto && m.cuentaEnPresupuesto && m.vinculoId)
      .map((m) => `${m.vinculo}:${m.vinculoId}`),
  );
  const faltan = (tipo: CompromisoDelMes["tipo"]) =>
    new Set(
      e.compromisos
        .filter((c) => c.tipo === tipo && !hechos.has(`${tipo}:${c.id}`))
        .map((c) => c.id),
    ).size;
  return {
    metasSinAporte: faltan("goal"),
    deudasSinPago: faltan("debt"),
    sobresSinMovimiento: e.sobres.filter((s) => !s.derivado && s.budget > 0 && !(s.spent > 0))
      .length,
    transaccionesSinSobre: e.movimientos.filter((m) => m.sinSobre).length,
  };
}

// ── El ritual completo ──────────────────────────────────────────────────────

/** Los pendientes de un mes ya cerrado que se resuelven en una pantalla con selector de mes. */
const CON_SELECTOR_DE_MES: ReadonlySet<string> = new Set(["/transacciones", "/gastos"]);

export function ritualDeCierre(e: EntradaDelRitual): RitualDeCierre {
  const mes = nombreDelMes(e.mes.month);
  const titulo = `Cierre de ${mes}`;
  const enElMes = (ruta: string) =>
    e.aRuta(
      !e.mes.enCurso && CON_SELECTOR_DE_MES.has(ruta)
        ? `${ruta}?mes=${e.mes.year}-${String(e.mes.month).padStart(2, "0")}`
        : ruta,
    );

  const gastos = e.movimientos.filter((m) => m.esGasto && m.cuentaEnPresupuesto).length;
  if (gastos < MINIMO_DE_GASTOS) {
    return {
      tipo: "pocos_datos",
      titulo,
      nombreMes: mes,
      encabezado:
        gastos === 0
          ? `No hay gastos registrados en ${mes}`
          : `Hay ${contar(gastos, "un gasto registrado", "gastos registrados")} en ${mes}`,
      explicacion: `${gastos === 0 ? "" : "Es muy poco para sacar conclusiones. "}Si te faltó anotar algo, todavía podés agregarlo.`,
      ruta: enElMes("/transacciones"),
    };
  }

  const fmt = (n: number) => formatMoney(n, e.moneda);
  const verbo = e.mes.enCurso ? "Llevás gastados" : "Gastaste";
  const gasto =
    e.presupuesto > 0
      ? `${verbo} ${fmt(e.gastado)} de ${fmt(e.presupuesto)} presupuestados.`
      : `${verbo} ${fmt(e.gastado)}.`;
  return {
    tipo: "completo",
    titulo,
    nombreMes: mes,
    veredicto: e.veredicto ?? gasto,
    gasto: e.veredicto === null ? null : gasto,
    logros: logrosDelMes(e),
    aprendizaje: aprendizajeDelMes(e),
    pendientes: pendientesDeCierre(conteosDelRitual(e)).map((p) => ({
      clave: p.clave,
      texto: p.texto,
      ruta: enElMes(p.ruta),
    })),
  };
}
