/**
 * «Tu semana» (serie Hábito, H-06): todo lo que la hoja escribe. Puro: recibe lo que ya calcularon
 * los motores y decide textos, tonos y qué tarjeta tiene algo que decir.
 *
 * La semana va de lunes a domingo, sobre fechas `YYYY-MM-DD` que ya vienen en la zona de la persona.
 * Cuatro lecturas: el ritmo del mes, el sobre que mejor se portó, lo inusual y una acción. Ningún
 * veredicto nace acá: el ritmo es el de «libre para gastar», lo inusual es el de «Lo que se salió de
 * lo normal» y la acción es la primera del motor de acciones.
 */
import { formatDecimal, formatMoney } from "@/lib/format";
import { RITMO_PESO_MINIMO, type SenalRitmo } from "@/lib/rhythm/spend-pace";
import type { ActionPlan } from "@/modules/actions/types";
import { ANOMALIA, type AnomaliaDeGasto } from "@/modules/financial-base/engine/anomalias-gasto";
import {
  DIAS_DE_MES_RECIEN_ABIERTO,
  TOLERANCIA_RITMO,
  type LibreParaGastar,
} from "@/modules/financial-base/engine/free-to-spend";
import {
  lecturaDelRitmo,
  sinIngresos,
  type TonoRitmo,
} from "@/modules/financial-base/engine/ritmo-lectura";

import { MES_LARGO } from "./flujo-resumen-v2";
import { accionesDeHoy, hrefDeAccion, lunesDe, tonoDelChip } from "./hoy-acciones-v2";
import { cuentaSinDatos, ojoDeHoy, veredictoEnPildora } from "./hoy-panel-v2";

// ── Fechas ──────────────────────────────────────────────────────────────────

export type SemanaCual = "pasada" | "enCurso";
export type Semana = {
  desde: string;
  /** El domingo. */
  hasta: string;
  /** El último día que ya pasó: el domingo en la semana pasada, hoy en la que está en curso. */
  corte: string;
};

/** `n` días después de una fecha. En UTC: la fecha ya viene en la zona de la persona. */
export function sumarDias(iso: string, n: number): string {
  const [a, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

const mesDe = (iso: string) => iso.slice(0, 7);
const diaDe = (iso: string) => Number(iso.slice(8, 10));
const nombreDe = (iso: string) => MES_LARGO[Number(iso.slice(5, 7)) - 1] ?? "";
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function diasDelMes(mes: string): number {
  return new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate();
}

/** La semana pasada completa y la que está en curso, para el día de hoy de la persona. */
export function semanasDe(hoyISO: string): Record<SemanaCual, Semana> {
  const lunes = lunesDe(hoyISO);
  const domingoPasado = sumarDias(lunes, -1);
  return {
    pasada: { desde: sumarDias(lunes, -7), hasta: domingoPasado, corte: domingoPasado },
    enCurso: { desde: lunes, hasta: sumarDias(lunes, 6), corte: hoyISO },
  };
}

/** Los meses que toca una semana hasta su corte: uno, o dos si el mes cambió en el medio. */
export function mesesDe(s: Semana): string[] {
  return [...new Set([mesDe(s.desde), mesDe(s.corte)])];
}

/** «14 al 20 de diciembre», «28 de diciembre al 3 de enero». */
export function rangoDe(s: Semana): string {
  return mesDe(s.desde) === mesDe(s.hasta)
    ? `${diaDe(s.desde)} al ${diaDe(s.hasta)} de ${nombreDe(s.hasta)}`
    : `${diaDe(s.desde)} de ${nombreDe(s.desde)} al ${diaDe(s.hasta)} de ${nombreDe(s.hasta)}`;
}

/**
 * A qué día se lee el ritmo de una semana. El último que ya pasó; pero si la semana pasada terminó
 * el 1 o el 2 de un mes nuevo, todavía no hay ritmo que medir: se lee cómo cerró el mes anterior.
 */
export function diaDelRitmo(s: Semana, cual: SemanaCual): string {
  const recienAbierto = diaDe(s.corte) <= DIAS_DE_MES_RECIEN_ABIERTO;
  if (cual === "pasada" && recienAbierto && mesDe(s.desde) !== mesDe(s.corte))
    return sumarDias(`${mesDe(s.corte)}-01`, -1);
  return s.corte;
}

// ── Entrada ─────────────────────────────────────────────────────────────────

export type GastoDeLaSemana = {
  id: string;
  categoriaId: string | null;
  /** En la moneda de visualización. */
  valor: number;
  fecha: string;
};

/** Un sobre con su presupuesto del mes, en la moneda en que la persona lo configuró. */
export type SobreDelMes = {
  id: string;
  nombre: string;
  presupuesto: number;
  moneda: string;
  /** El mismo presupuesto en la moneda de visualización: para pesar y para comparar. */
  peso: number;
  /** Nace de una deuda, una meta o una póliza: no se gasta desde el sobre. */
  derivado: boolean;
};

export type MesDeTuSemana = {
  /** `null` si no se pudo leer. */
  libre: LibreParaGastar | null;
  /** `null` si no se pudieron leer: no es lo mismo que no tener sobres. */
  sobres: SobreDelMes[] | null;
};

export type AnomaliaDeTuSemana = AnomaliaDeGasto & { categoriaNombre: string; mes: string };

export type EntradaTuSemana = {
  hoyISO: string;
  moneda: string;
  /** Los gastos del mes en curso y los seis anteriores. */
  gastos: GastoDeLaSemana[];
  /** Lo de cada mes que tocan las dos semanas, por `YYYY-MM`. */
  meses: Readonly<Record<string, MesDeTuSemana | undefined>>;
  /** Los sobres que hoy van más rápido que el mes, el primero adelante (`detectarRitmo`). */
  senales: SenalRitmo[];
  /** Lo inusual de los meses de cada semana, leído hasta su corte. */
  anomalias: Record<SemanaCual, AnomaliaDeTuSemana[]>;
  /** El plan de acciones; `null` si no se pudo leer. */
  plan: Pick<ActionPlan, "hero" | "now"> | null;
  /** ¿El plan de la persona incluye Crecimiento? */
  conCrecimiento: boolean;
};

// ── Salida ──────────────────────────────────────────────────────────────────

export type LecturaDeTarjeta = { titulo: string; texto: string };

export type RitmoDeTuSemana = {
  /** «Así ibas el domingo 20», «Así vas hoy», «Así cerró noviembre»; `null` si no hay ritmo que fechar. */
  cuando: string | null;
  veredicto: string;
  tono: TonoRitmo;
  /** El sobre que va más rápido, solo en la semana en curso. */
  detalle: string | null;
};

export type SemanaV2 = {
  /** «14 al 20 de diciembre». */
  rango: string;
  /** «₡84.000»; `null` si no hay gastos registrados. */
  gastado: string | null;
  ritmo: RitmoDeTuSemana;
  /** `null` las dos cuando la semana no tiene gastos: lo dice `vacia`. */
  sobre: LecturaDeTarjeta | null;
  inusual: LecturaDeTarjeta | null;
  vacia: LecturaDeTarjeta | null;
};

export type AccionDeTuSemana = {
  titulo: string;
  por: string;
  /** Lo que se gana al hacerla. El impacto que solo describe la situación ya lo dice `por`. */
  ganancia: string | null;
  href: string | null;
};

export type TuSemanaV2 = {
  /** Una cuenta que todavía no tiene nada que contar: reemplaza todo lo demás. */
  nueva: LecturaDeTarjeta | null;
  semanas: Record<SemanaCual, SemanaV2>;
  accion: AccionDeTuSemana;
};

// ── 1 · El ritmo ────────────────────────────────────────────────────────────

/**
 * «Libre para gastar» leído a un día que ya pasó de su mes. El motor da el veredicto de hoy y la
 * serie día a día; con ella se rehace el desvío de ese día y el MISMO veredicto, con las mismas
 * tolerancias. El titular (`monto`) sigue siendo el de hoy.
 */
export function ritmoAlDia(libre: LibreParaGastar, dia: number): LibreParaGastar {
  const punto = libre.ritmo[dia - 1];
  if (!punto || punto.real === null || dia === libre.hoy) return libre;
  // La parte variable del presupuesto: el ideal del último día menos lo comprometido que incluye.
  // Con el mes cerrado, la serie solo suma lo comprometido que se pagó.
  const cierre = libre.ritmo[libre.ritmo.length - 1]?.ideal ?? 0;
  const cerrado = libre.hoy >= libre.diasDelMes;
  const comprometido = libre.compromisos.reduce(
    (s, c) => s + (cerrado ? c.monto - c.pendiente : c.monto),
    0,
  );
  const variable = Math.max(0, cierre - comprometido);
  const desvio = Math.round((punto.real - punto.ideal) * 100) / 100;
  let veredicto: LibreParaGastar["veredicto"];
  if (libre.veredicto === "sin_presupuesto") veredicto = "sin_presupuesto";
  else if (dia <= DIAS_DE_MES_RECIEN_ABIERTO) veredicto = "mes_recien_abierto";
  else if (Math.abs(desvio) <= variable * TOLERANCIA_RITMO) veredicto = "al_ritmo";
  else veredicto = desvio > 0 ? "por_encima" : "por_debajo";
  return { ...libre, hoy: dia, gastoAHoy: punto.real, desvio, veredicto };
}

function detalleDeSenal(senal: SenalRitmo | undefined): string | null {
  const salida = senal?.salidas.find((s) => s.tipo === "bajar_ritmo");
  if (!senal || salida?.tipo !== "bajar_ritmo") return null;
  if (!(salida.restante > 0)) return `${senal.path} ya usó su presupuesto del mes.`;
  const dias = salida.diasRestantes === 1 ? "1 día" : `${salida.diasRestantes} días`;
  return `${senal.path} es el sobre que va más rápido: quedan ${formatMoney(salida.restante, senal.currency)} para ${dias}.`;
}

const HOY = "Así vas hoy";

function leerRitmo(e: EntradaTuSemana, cual: SemanaCual, s: Semana): RitmoDeTuSemana {
  const fecha = diaDelRitmo(s, cual);
  const mes = mesDe(fecha);
  const nombre = nombreDe(fecha);
  const sinFecha = (veredicto: string, tono: TonoRitmo): RitmoDeTuSemana => ({
    cuando: null,
    veredicto,
    tono,
    detalle: null,
  });

  const libre = e.meses[mes]?.libre ?? null;
  if (!libre) return sinFecha("No pudimos calcular tu ritmo. Probá de nuevo en un rato.", "neutro");

  const alDia = ritmoAlDia(libre, diaDe(fecha));
  const lectura = lecturaDelRitmo(alDia, (n) => formatMoney(n, libre.moneda));
  const veredicto = veredictoEnPildora(lectura.frase);
  const yaCerro = mes !== mesDe(e.hoyISO);

  // Sin presupuesto, sin ingresos o con el mes recién abierto no hay ritmo que fechar.
  if (yaCerro && libre.veredicto === "sin_presupuesto")
    return sinFecha(`${mayuscula(nombre)} no tuvo presupuesto de gasto`, "neutro");
  if (yaCerro && sinIngresos(libre))
    return sinFecha(`${mayuscula(nombre)} no tiene ingresos registrados`, "neutro");
  if (libre.veredicto === "sin_presupuesto" || sinIngresos(libre))
    return sinFecha(veredicto, lectura.tono);

  // Que ya no quede nada libre manda sobre el ritmo, y es la noticia de hoy (o del cierre del mes),
  // no la del domingo.
  const sinNadaLibre = libre.monto < 0;
  const alCierre = `Así cerró ${nombre}`;
  if (yaCerro && sinNadaLibre) {
    const exceso = formatMoney(-libre.monto, libre.moneda);
    return {
      ...sinFecha(`Gastaste o comprometiste ${exceso} más que tu ingreso previsto`, lectura.tono),
      cuando: alCierre,
    };
  }
  if (cual === "enCurso") {
    return {
      ...sinFecha(veredicto, lectura.tono),
      cuando: alDia.veredicto === "mes_recien_abierto" && !sinNadaLibre ? null : HOY,
      detalle: detalleDeSenal(e.senales[0]),
    };
  }
  const elDomingo =
    diaDe(fecha) === diasDelMes(mes) ? alCierre : `Así ibas el domingo ${diaDe(fecha)}`;
  return {
    ...sinFecha(veredicto.replace(/^Vas al ritmo/, "Al ritmo"), lectura.tono),
    cuando: sinNadaLibre ? HOY : alDia.veredicto === "mes_recien_abierto" ? null : elDomingo,
  };
}

// ── 2 · El sobre que mejor se portó ─────────────────────────────────────────

const tienePresupuesto = (x: SobreDelMes) => !x.derivado && x.presupuesto > 0 && x.peso > 0;

/**
 * La parte que le toca a un sobre en una semana es su presupuesto repartido por día, hasta el corte;
 * si la semana cae en dos meses, cada día vale según el presupuesto del suyo. Gana el que más por
 * debajo de su parte quedó, en plata, entre los que se usaron: un sobre sin movimientos no se portó
 * bien ni mal. Quedan fuera los que pesan menos del 5 % del presupuesto (la misma vara del aviso de
 * ritmo), los que ya se pasaron en alguno de esos meses y los que gastaron en un mes sin presupuesto.
 * Las cifras vuelven en la moneda del sobre, que es la que la persona escribió.
 */
export function mejorSobre(
  e: Pick<EntradaTuSemana, "gastos" | "meses">,
  s: Semana,
): { sobre: SobreDelMes; gastado: number; parte: number } | null {
  const porMes = mesesDe(s).map((mes) => {
    const sobres = e.meses[mes]?.sobres ?? [];
    let dias = 0;
    for (let dia = s.desde; dia <= s.corte; dia = sumarDias(dia, 1)) if (mesDe(dia) === mes) dias++;
    return {
      mes,
      dias,
      sobres: new Map(sobres.filter(tienePresupuesto).map((x) => [x.id, x])),
      total: sobres.reduce((t, x) => t + Math.max(0, x.peso), 0),
    };
  });
  /** Lo gastado en el sobre en un mes, desde un día y hasta el corte de la semana. */
  const usado = (id: string, mes: string, desde: string) =>
    e.gastos
      .filter(
        (g) =>
          g.categoriaId === id &&
          g.valor > 0 &&
          mesDe(g.fecha) === mes &&
          g.fecha >= desde &&
          g.fecha <= s.corte,
      )
      .reduce((t, g) => t + g.valor, 0);

  const ids = new Set(porMes.flatMap((m) => [...m.sobres.keys()]));
  const candidatos = [...ids].flatMap((id) => {
    let gastado = 0;
    let parte = 0;
    // El del mes más nuevo que lo tenga: con su nombre y su moneda.
    let sobre: SobreDelMes | null = null;
    for (const m of porMes) {
      const enLaSemana = usado(id, m.mes, s.desde);
      const x = m.sobres.get(id);
      if (!x) {
        if (enLaSemana > 0) return [];
        continue;
      }
      if (x.peso / m.total < RITMO_PESO_MINIMO || usado(id, m.mes, `${m.mes}-01`) > x.peso)
        return [];
      gastado += enLaSemana;
      parte += (x.peso / diasDelMes(m.mes)) * m.dias;
      sobre = x;
    }
    if (!sobre || !(gastado > 0) || gastado >= parte) return [];
    const aSuMoneda = sobre.presupuesto / sobre.peso;
    const suyo = { gastado: gastado * aSuMoneda, parte: parte * aSuMoneda };
    // Una diferencia que desaparece al redondear diría «usó $5 de los $5».
    if (formatMoney(suyo.gastado, sobre.moneda) === formatMoney(suyo.parte, sobre.moneda))
      return [];
    return [{ sobre, ...suyo, margen: parte - gastado }];
  });
  const mejor = candidatos.sort(
    (a, b) => b.margen - a.margen || a.sobre.nombre.localeCompare(b.sobre.nombre, "es"),
  )[0];
  return mejor ? { sobre: mejor.sobre, gastado: mejor.gastado, parte: mejor.parte } : null;
}

function leerSobre(e: EntradaTuSemana, cual: SemanaCual, s: Semana): LecturaDeTarjeta {
  const deCadaMes = mesesDe(s).map((m) => e.meses[m]?.sobres ?? null);
  if (deCadaMes.some((sobres) => sobres === null)) {
    return {
      titulo: "No pudimos leer tus sobres",
      texto: "Probá de nuevo en un rato. Están en Flujo, en la vista Gastos.",
    };
  }
  if (!deCadaMes.some((sobres) => sobres?.some(tienePresupuesto))) {
    return {
      titulo: "Todavía no hay sobres con presupuesto",
      texto: "Cuando les pongás un monto, acá vas a ver cuál se portó mejor.",
    };
  }
  const mejor = mejorSobre(e, s);
  if (!mejor) {
    return {
      titulo: "Esta vez no hay uno para destacar",
      texto: "Va a aparecer cuando uno de los principales use menos de lo que le toca.",
    };
  }
  const fmt = (n: number) => formatMoney(n, mejor.sobre.moneda);
  return {
    titulo: mejor.sobre.nombre,
    texto:
      cual === "pasada"
        ? `Usó ${fmt(mejor.gastado)} de los ${fmt(mejor.parte)} que le tocaban en la semana.`
        : `Lleva ${fmt(mejor.gastado)} de los ${fmt(mejor.parte)} que le tocaban hasta hoy.`,
  };
}

// ── 3 · Lo inusual ──────────────────────────────────────────────────────────

/** «1,6 veces», «3 veces», «13 veces». */
function vecesLegibles(v: number): string {
  return `${v >= 10 ? Math.round(v) : formatDecimal(v, 1).replace(/,0$/, "")} veces`;
}

function leerInusual(
  e: EntradaTuSemana,
  cual: SemanaCual,
  s: Semana,
  deLaSemana: GastoDeLaSemana[],
): LecturaDeTarjeta {
  const fmt = (n: number) => formatMoney(n, e.moneda);
  // Primero un gasto puntual de la semana; si no hubo, un sobre que se movió en ella y va por
  // encima de lo suyo en el mes. Las listas llegan con el mayor exceso adelante.
  for (const a of e.anomalias[cual]) {
    if (a.tipo !== "movimiento" || a.fecha < s.desde || a.fecha > s.corte) continue;
    return {
      titulo: a.comercio ?? a.categoriaNombre,
      texto: `${fmt(a.valor)} el ${ojoDeHoy(a.fecha).toLowerCase()}: ${vecesLegibles(a.veces)} lo que solés gastar cada vez en ${a.categoriaNombre}.`,
    };
  }
  for (const a of e.anomalias[cual]) {
    if (a.tipo !== "categoria") continue;
    if (!deLaSemana.some((g) => g.categoriaId === a.categoriaId && mesDe(g.fecha) === a.mes))
      continue;
    // Se leyó hasta el domingo: si el mes siguió, se dice hasta cuándo.
    const hasta =
      cual === "pasada" && a.mes === mesDe(s.corte) && diaDe(s.corte) < diasDelMes(a.mes)
        ? ` hasta el ${diaDe(s.corte)}`
        : "";
    return {
      titulo: a.categoriaNombre,
      texto: `${fmt(a.valor)} en ${nombreDe(a.mes)}${hasta}: ${vecesLegibles(a.veces)} tu promedio de los tres meses anteriores.`,
    };
  }
  const previos = e.gastos.filter((g) => mesDe(g.fecha) < mesDe(s.corte));
  if (new Set(previos.map((g) => mesDe(g.fecha))).size < ANOMALIA.minMesesConGasto) {
    return {
      titulo: "Todavía no hay con qué comparar",
      texto: "Con dos meses de gastos registrados te podemos decir qué se sale de lo normal.",
    };
  }
  // Los detectores callan ante un sobre sin historia: callar no es decir que sea normal.
  const conocidos = new Set(previos.map((g) => g.categoriaId));
  const hayNuevos = deLaSemana.some((g) => !g.categoriaId || !conocidos.has(g.categoriaId));
  return {
    titulo: "Nada fuera de lo normal",
    texto: hayNuevos
      ? "Eso vimos en los sobres que ya usabas. En los nuevos todavía no hay con qué comparar."
      : "No vimos gastos muy por encima de los que solés hacer.",
  };
}

// ── 4 · Una acción ──────────────────────────────────────────────────────────

/** Las pantallas de Crecimiento: a quien no lo tiene en su plan no se le propone ir ahí. */
const RUTAS_DE_CRECIMIENTO = /^\/(?:patrimonio|mi-rich-life)(?:[/?#]|$)/;

function leerAccion(e: EntradaTuSemana): AccionDeTuSemana {
  if (!e.plan) {
    return {
      titulo: "No pudimos traer tu acción",
      por: "Probá de nuevo en un rato o buscala en Hoy, en la vista Acciones.",
      ganancia: null,
      href: null,
    };
  }
  const accion = accionesDeHoy(e.plan).find(
    (a) => e.conCrecimiento || !(a.kind === "crecer" || RUTAS_DE_CRECIMIENTO.test(a.route)),
  );
  if (!accion) {
    return {
      titulo: "Por ahora no hay una acción para proponerte",
      por: "Cuando algo de tu mes pida una decisión, va a aparecer acá.",
      ganancia: null,
      href: null,
    };
  }
  return {
    titulo: accion.title,
    por: accion.why,
    ganancia: tonoDelChip(accion) === "pos" ? accion.impact.label : null,
    href: hrefDeAccion(accion.key),
  };
}

// ── La hoja ─────────────────────────────────────────────────────────────────

function sinGastos(e: EntradaTuSemana, cual: SemanaCual, s: Semana): LecturaDeTarjeta {
  if (cual === "enCurso") {
    return {
      titulo: "Esta semana no tiene gastos registrados",
      texto: "Registrá el primero y acá vas a ver cómo va.",
    };
  }
  return e.gastos.some((g) => g.fecha < s.desde)
    ? {
        titulo: "No hay gastos registrados en esta semana",
        texto: "Si hubo alguno, registralo con su fecha y se suma acá.",
      }
    : {
        titulo: "Todavía no hay una semana completa",
        texto: "La primera vas a verla acá el lunes.",
      };
}

function leerSemana(e: EntradaTuSemana, cual: SemanaCual, s: Semana): SemanaV2 {
  const gastos = e.gastos.filter((g) => g.valor > 0 && g.fecha >= s.desde && g.fecha <= s.corte);
  const vacia = gastos.length === 0;
  const total = gastos.reduce((t, g) => t + g.valor, 0);
  return {
    rango: rangoDe(s),
    gastado: vacia ? null : formatMoney(total, e.moneda),
    ritmo: leerRitmo(e, cual, s),
    sobre: vacia ? null : leerSobre(e, cual, s),
    inusual: vacia ? null : leerInusual(e, cual, s, gastos),
    vacia: vacia ? sinGastos(e, cual, s) : null,
  };
}

export function tuSemanaV2(e: EntradaTuSemana): TuSemanaV2 {
  const semanas = semanasDe(e.hoyISO);
  const libre = e.meses[mesDe(e.hoyISO)]?.libre ?? null;
  const nueva = e.gastos.length === 0 && (!libre || cuentaSinDatos(libre));
  return {
    nueva: nueva
      ? {
          titulo: "Tu semana empieza con el primer gasto",
          texto: "Registrá tus gastos por unos días y acá vas a ver cómo te fue.",
        }
      : null,
    semanas: {
      pasada: leerSemana(e, "pasada", semanas.pasada),
      enCurso: leerSemana(e, "enCurso", semanas.enCurso),
    },
    accion: leerAccion(e),
  };
}
