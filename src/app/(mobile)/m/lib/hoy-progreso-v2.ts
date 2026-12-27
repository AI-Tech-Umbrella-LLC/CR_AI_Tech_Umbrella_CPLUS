/**
 * Hoy · Progreso de `/m` v2 — todo lo que la pantalla escribe. Puro: el componente
 * (`hoy-progreso-v2.tsx`) no decide un texto, un alto de barra ni un color.
 *
 * La pantalla es la del mockup `Hoy-Progreso.dc.html`: cuánto se ahorró en los últimos seis
 * meses, cómo cerró cada uno y tres renglones de fondo (el fondo de defensa, las deudas, el
 * patrimonio). Ningún número se calcula de cero acá: los cierres salen del histórico real que ya
 * alimenta los gráficos de Flujo, y las deudas y el patrimonio de la serie mensual de patrimonio.
 *
 * Qué es «ahorro» en esta pantalla: de lo que entró, lo que NO se consumió. Es decir, lo que
 * quedó libre al cierre MÁS lo que se mandó a metas, fondos e inversiones (que la app anota como
 * gasto, pero es plata que sigue siendo de la persona). Contar solo lo libre le diría «0 %» a
 * quien aparta todos los meses y cierra en cero.
 */
import { formatDecimal, formatMoney } from "@/lib/format";
import { OBJETIVO_DE_TASA_DE_AHORRO } from "@/modules/financial-base/engine/health";

import { cifraCorta, ojoDeHoy } from "./hoy-panel-v2";

/** El mes en curso y los cinco anteriores: las seis barras del mockup. */
export const MESES_DE_PROGRESO = 6;

const MES_LARGO = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "setiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
const MES_CORTO = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Oct",
  "Nov",
  "Dic",
];

const indiceDe = (mes: string) => Math.min(11, Math.max(0, Number(mes.slice(5, 7)) - 1));
const mesLargo = (mes: string) => MES_LARGO[indiceDe(mes)]!;
const mesCorto = (mes: string) => MES_CORTO[indiceDe(mes)]!;
const conMayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** `YYYY-MM` corrido `n` meses hacia atrás. */
export function mesMenos(mes: string, n: number): string {
  const total = Number(mes.slice(0, 4)) * 12 + (Number(mes.slice(5, 7)) - 1) - n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** Los seis meses de la pantalla, del más viejo al que está en curso. */
export function mesesDeLaVentana(mesEnCurso: string): string[] {
  return Array.from({ length: MESES_DE_PROGRESO }, (_, i) =>
    mesMenos(mesEnCurso, MESES_DE_PROGRESO - 1 - i),
  );
}

/** Un mes ya cerrado, más lo que ese mes fue a metas e inversiones. */
export type CierreDeMes = {
  /** `YYYY-MM`. */
  mes: string;
  ingreso: number;
  /** Lo que quedó libre al cierre: ingreso − gasto. Negativo si se gastó más de lo que entró. */
  libre: number;
  /** Lo que ese mes se mandó a metas, fondos e inversiones. */
  aportes: number;
};

/** Qué vínculos de un gasto son ahorro: lo que fue a una meta (o fondo) y lo que se invirtió. */
const VINCULOS_DE_AHORRO: ReadonlySet<string> = new Set(["goal", "holding"]);

/**
 * Arma los meses de la ventana a partir de lo que la app ya calcula: el histórico real mes a mes
 * (el de los gráficos de Flujo: lo que entró, lo que salió y lo que quedó) y los gastos de la
 * ventana, de los que salen los aportes.
 *
 * Un mes sin ningún movimiento no es un mes que «cerró en cero a favor»: es un mes del que no se
 * sabe nada (la cuenta todavía no existía, o no se registró). No entra.
 */
export function armarCierres(
  historia: { mes: string; realIncome: number; realExpense: number; freeCashflow: number }[],
  gastos: { fecha: string; valor: number; vinculo: string | null }[],
): CierreDeMes[] {
  const aportes = new Map<string, number>();
  for (const g of gastos) {
    if (!(g.valor > 0) || !g.vinculo || !VINCULOS_DE_AHORRO.has(g.vinculo)) continue;
    const mes = g.fecha.slice(0, 7);
    aportes.set(mes, (aportes.get(mes) ?? 0) + g.valor);
  }
  return historia
    .filter((h) => h.realIncome !== 0 || h.realExpense !== 0)
    .map((h) => ({
      mes: h.mes,
      ingreso: h.realIncome,
      libre: h.freeCashflow,
      aportes: aportes.get(h.mes) ?? 0,
    }))
    .sort((a, b) => a.mes.localeCompare(b.mes));
}

/**
 * El fondo de defensa que está activo: el de emergencia, el de paz o ninguno (ya completos). Los
 * montos van en `moneda`, la principal, que puede no ser la de visualización.
 */
export type FondoDeProgreso =
  | { tipo: "emergencia"; actual: number; objetivo: number; moneda: string }
  | { tipo: "paz"; actual: number; objetivo: number; meses: number }
  | { tipo: "completos" };

/** Del plan de fondos de defensa, el que está activo, con lo que la pantalla necesita de él. */
export function fondoDeProgreso(plan: {
  activeFund: "emergency" | "peace" | "done";
  emergency: { current: number; target: number };
  peace: { current: number; target: number; months: number };
  currency: string;
}): FondoDeProgreso {
  if (plan.activeFund === "done") return { tipo: "completos" };
  return plan.activeFund === "peace"
    ? {
        tipo: "paz",
        actual: plan.peace.current,
        objetivo: plan.peace.target,
        meses: plan.peace.months,
      }
    : {
        tipo: "emergencia",
        actual: plan.emergency.current,
        objetivo: plan.emergency.target,
        moneda: plan.currency,
      };
}

/** Un saldo hoy y el mismo saldo en el punto de comparación (o `null` si no hay historia). */
export type CambioEnElAnio = {
  ahora: number;
  antes: number | null;
  /** El mes del punto de comparación, `YYYY-MM`. */
  desde: string | null;
};

/**
 * De una serie mensual, el valor de hoy y el del punto contra el que se compara «este año»: el
 * último cierre ANTERIOR a enero. Si la cuenta es más nueva que eso, el primer mes del año que
 * tenga dato (y la pantalla dice «desde marzo» en vez de «este año»). Con un solo punto no hay
 * comparación.
 */
export function cambioEnElAnio(
  serie: { mes: string; valor: number }[],
  mesEnCurso: string,
): CambioEnElAnio | null {
  const hasta = serie.filter((p) => p.mes <= mesEnCurso).sort((a, b) => a.mes.localeCompare(b.mes));
  const ultimo = hasta[hasta.length - 1];
  if (!ultimo) return null;
  const enero = `${mesEnCurso.slice(0, 4)}-01`;
  const previos = hasta.filter((p) => p.mes < enero);
  const base = previos[previos.length - 1] ?? hasta.find((p) => p.mes >= enero);
  return base && base.mes !== ultimo.mes
    ? { ahora: ultimo.valor, antes: base.valor, desde: base.mes }
    : { ahora: ultimo.valor, antes: null, desde: null };
}

/**
 * Un importe en un renglón: entero mientras quepa («₡610.000»), corto desde el millón
 * («₡2,1 M»). Sin signo: el signo lo pone quien sabe si es un cambio o un saldo.
 */
export function cifraDeFila(monto: number, moneda: string): string {
  const abs = Math.abs(monto);
  return abs < 1_000_000 ? formatMoney(abs, moneda, 0) : cifraCorta(abs, moneda);
}

export type BarraDeProgreso = {
  mes: string;
  /** «Jul». */
  etiqueta: string;
  /** Alto de la barra, 0–100. 0 = de ese mes no hay movimientos. */
  alto: number;
  /** Cerró en contra: barra y etiqueta en rojo. */
  enContra: boolean;
  /** El mes en curso: va atenuado, todavía no cerró. */
  enCurso: boolean;
  /** Lo que dice la etiqueta al explorar la barra con el dedo: «Jul · cerró ₡175.000 a favor». */
  texto: string;
};

export type FilaDeProgreso = {
  id: "fondo" | "deudas" | "patrimonio";
  titulo: string;
  detalle: string;
  /** Lo que va a la derecha: «65 %», «−₡610.000», «+₡2,1 M». */
  dato: string;
  /** `pos`: una buena noticia; `neg`: una mala; `null`: un dato sin juicio. */
  tono: "pos" | "neg" | null;
  /** Solo el fondo: cuánto del anillo se llena, 0–100. */
  anillo?: number;
  href: string;
};

export type HoyProgresoV2 = {
  ojo: string;
  etiqueta: string;
  /** «24», «−5», o «—» si todavía no cerró ningún mes. */
  cifra: string;
  /** `false` cuando la cifra es «—»: no lleva el signo de porcentaje. */
  conPorcentaje: boolean;
  veredicto: { texto: string; tono: "pos" | "aviso" | "neutro" };
  pie: string;
  barras: BarraDeProgreso[];
  /** El gráfico dicho con palabras, para quien no lo ve. */
  descripcion: string;
  nota: string;
  filas: FilaDeProgreso[];
};

/** Para que una barra con valor se vea aunque sea chica al lado de las demás. */
const ALTO_MINIMO = 6;

export function hoyProgresoV2(entrada: {
  hoyISO: string;
  moneda: string;
  /** Los meses con movimientos. El mes en curso y los de fuera de la ventana se ignoran. */
  cierres: CierreDeMes[];
  /** «Libre para gastar» del mes en curso; `null` si no se pudo leer. */
  libreEnCurso: number | null;
  /**
   * El mes en curso todavía no tiene ingresos cargados: su negativo no es «por encima», es lo
   * gastado y comprometido. La barra no se marca en contra.
   */
  enCursoSinIngresos?: boolean;
  fondo: FondoDeProgreso | null;
  deudas: CambioEnElAnio | null;
  patrimonio: CambioEnElAnio | null;
}): HoyProgresoV2 {
  const { moneda } = entrada;
  const enCurso = entrada.hoyISO.slice(0, 7);
  const ventana = mesesDeLaVentana(enCurso);
  const porMes = new Map(entrada.cierres.map((c) => [c.mes, c]));
  const cerrados = ventana
    .slice(0, -1)
    .map((mes) => porMes.get(mes))
    .filter((c): c is CierreDeMes => Boolean(c));

  // ── El titular ──────────────────────────────────────────────────────────────────────────
  const ingreso = cerrados.reduce((s, c) => s + c.ingreso, 0);
  const ahorrado = cerrados.reduce((s, c) => s + c.libre + c.aportes, 0);
  const tasa = ingreso > 0 ? Math.round((ahorrado / ingreso) * 100) : null;
  const objetivo = Math.round(OBJETIVO_DE_TASA_DE_AHORRO * 100);
  const aFavor = cerrados.filter((c) => c.libre >= 0).length;

  let veredicto: HoyProgresoV2["veredicto"];
  let pie: string;
  if (tasa === null) {
    veredicto = { texto: "Todavía no cerró ningún mes", tono: "neutro" };
    pie = `Cuando cierre ${mesLargo(enCurso)}, acá vas a ver cuánto ahorraste.`;
  } else {
    const puntos = tasa - objetivo;
    const cuantos = `${Math.abs(puntos)} ${Math.abs(puntos) === 1 ? "punto" : "puntos"}`;
    veredicto =
      puntos > 0
        ? { texto: `${cuantos} sobre tu objetivo de ${objetivo} %`, tono: "pos" }
        : puntos === 0
          ? { texto: `En tu objetivo de ${objetivo} %`, tono: "pos" }
          : { texto: `${cuantos} bajo tu objetivo de ${objetivo} %`, tono: "aviso" };
    pie =
      cerrados.length === 1
        ? `El mes cerrado terminó ${aFavor === 1 ? "a favor" : "en contra"}`
        : aFavor === cerrados.length
          ? `Los ${cerrados.length} meses cerrados terminaron a favor`
          : `${aFavor} de los ${cerrados.length} meses cerrados terminaron a favor`;
  }

  // ── Cómo cerró cada mes ─────────────────────────────────────────────────────────────────
  const valores = ventana.map((mes) =>
    mes === enCurso ? entrada.libreEnCurso : (porMes.get(mes)?.libre ?? null),
  );
  const tope = Math.max(
    0,
    ...valores.map((v, i) =>
      ventana[i] === enCurso && entrada.enCursoSinIngresos ? 0 : Math.abs(v ?? 0),
    ),
  );
  const barras: BarraDeProgreso[] = ventana.map((mes, i) => {
    const v = valores[i] ?? null;
    if (mes === enCurso && v !== null && entrada.enCursoSinIngresos) {
      return {
        mes,
        etiqueta: mesCorto(mes),
        alto: 0,
        enContra: false,
        enCurso: true,
        texto: `${mesCorto(mes)} · en curso · sin ingresos cargados`,
      };
    }
    return {
      mes,
      etiqueta: mesCorto(mes),
      alto:
        v === null || tope === 0
          ? 0
          : v === 0
            ? 0
            : Math.max(ALTO_MINIMO, Math.round((Math.abs(v) / tope) * 100)),
      enContra: v !== null && v < 0,
      enCurso: mes === enCurso,
      texto:
        v === null
          ? `${mesCorto(mes)} · sin movimientos`
          : mes === enCurso
            ? `${mesCorto(mes)} · en curso · ${formatMoney(Math.abs(v), entrada.moneda, 0)} ${v < 0 ? "por encima" : "libres"}`
            : `${mesCorto(mes)} · cerró ${formatMoney(Math.abs(v), entrada.moneda, 0)} ${v < 0 ? "por encima" : "a favor"}`,
    };
  });

  const enContra = cerrados.filter((c) => c.libre < 0);
  const sinCierre = ventana.length - 1 - cerrados.length;
  const partes = [
    `${aFavor} ${aFavor === 1 ? "mes" : "meses"} a favor`,
    `${enContra.length} en contra`,
    ...(sinCierre > 0 ? [`${sinCierre} sin movimientos`] : []),
  ];
  const descripcion =
    `Libre al cierre de ${mesLargo(ventana[0]!)} a ${mesLargo(enCurso)}: ` +
    `${partes.join(", ")} y ${mesLargo(enCurso)} en curso`;

  const peor = [...enContra].sort((a, b) => a.libre - b.libre)[0];
  const nota =
    (peor
      ? `${conMayuscula(mesLargo(peor.mes))} cerró ${formatMoney(-peor.libre, moneda, 0)} por encima. `
      : cerrados.length > 0
        ? "Ningún mes cerrado terminó en contra. "
        : "") + `${conMayuscula(mesLargo(enCurso))} va en curso.`;

  // ── Los tres renglones ──────────────────────────────────────────────────────────────────
  const filas: FilaDeProgreso[] = [];

  if (entrada.fondo) {
    const f = entrada.fondo;
    if (f.tipo === "completos") {
      filas.push({
        id: "fondo",
        titulo: "Fondos de defensa",
        detalle: "Emergencia y paz, completos",
        dato: "100 %",
        tono: null,
        anillo: 100,
        href: "/m/fondos",
      });
    } else {
      const progreso = f.objetivo > 0 ? Math.max(0, f.actual) / f.objetivo : 0;
      const pct = Math.min(100, Math.round(progreso * 100));
      filas.push({
        id: "fondo",
        titulo: f.tipo === "paz" ? "Fondo de paz" : "Fondo de emergencia",
        detalle:
          f.tipo === "paz"
            ? `${formatDecimal(Math.min(f.meses, progreso * f.meses), 1)} de ${f.meses} meses cubiertos`
            : `${cifraDeFila(f.actual, f.moneda)} de ${cifraDeFila(f.objetivo, f.moneda)}`,
        dato: `${pct} %`,
        tono: null,
        anillo: pct,
        href: "/m/fondos",
      });
    }
  }

  const desdeCuando = (c: CambioEnElAnio) =>
    c.desde && c.desde >= `${enCurso.slice(0, 4)}-01` ? `desde ${mesLargo(c.desde)}` : "este año";

  const d = entrada.deudas;
  if (d && (d.ahora > 0 || (d.antes ?? 0) > 0)) {
    const cambio = d.antes === null ? null : Math.round(d.ahora - d.antes);
    filas.push({
      id: "deudas",
      titulo: "Deudas",
      detalle:
        cambio === null
          ? "Último registro"
          : cambio < 0
            ? `Bajaron ${desdeCuando(d)}`
            : cambio > 0
              ? `Subieron ${desdeCuando(d)}`
              : `Sin cambio ${desdeCuando(d)}`,
      dato:
        cambio === null || cambio === 0
          ? cifraDeFila(d.ahora, moneda)
          : `${cambio < 0 ? "−" : "+"}${cifraDeFila(cambio, moneda)}`,
      // Con las deudas, bajar es la buena noticia.
      tono: cambio === null || cambio === 0 ? null : cambio < 0 ? "pos" : "neg",
      href: "/m/deudas",
    });
  }

  const p = entrada.patrimonio;
  if (p) {
    const cambio = p.antes === null ? null : Math.round(p.ahora - p.antes);
    const saldo = `${p.ahora < 0 ? "−" : ""}${cifraDeFila(p.ahora, moneda)}`;
    filas.push({
      id: "patrimonio",
      titulo: "Patrimonio neto",
      detalle:
        cambio === null
          ? "Último registro"
          : cambio > 0
            ? `Creció ${desdeCuando(p)}`
            : cambio < 0
              ? `Bajó ${desdeCuando(p)}`
              : `Sin cambio ${desdeCuando(p)}`,
      dato:
        cambio === null || cambio === 0
          ? saldo
          : `${cambio > 0 ? "+" : "−"}${cifraDeFila(cambio, moneda)}`,
      tono: cambio === null || cambio === 0 ? null : cambio > 0 ? "pos" : "neg",
      href: "/m/patrimonio",
    });
  }

  return {
    ojo: ojoDeHoy(entrada.hoyISO),
    etiqueta:
      cerrados.length === MESES_DE_PROGRESO - 1 || cerrados.length === 0
        ? `Ahorro de los últimos ${MESES_DE_PROGRESO} meses`
        : cerrados.length === 1
          ? "Ahorro del último mes cerrado"
          : `Ahorro de los últimos ${cerrados.length} meses cerrados`,
    cifra: tasa === null ? "—" : `${tasa < 0 ? "−" : ""}${Math.abs(tasa)}`,
    conPorcentaje: tasa !== null,
    veredicto,
    pie,
    barras,
    descripcion,
    nota,
    filas,
  };
}
