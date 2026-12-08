/**
 * Planes · Deudas de `/m` v2 — todo lo que la pantalla escribe. Puro: el componente
 * (`planes-deudas-v2.tsx`) no decide un texto, un trazo ni un color.
 *
 * La pantalla es la del mockup `Planes-Deudas.dc.html`: cuándo se queda libre de deudas y cuánto
 * antes que pagando solo los mínimos, «Cómo baja lo que debés» (el plan contra los mínimos) y cada
 * deuda con su orden, su tasa, su cuota y cuándo sale.
 *
 * Nada se simula acá: «tu plan» es `simulateStrategy` con lo que hoy se paga de cada deuda, en el
 * orden que recomienda `recommendMethod`, pasando la cuota de la que sale a la siguiente; «los
 * mínimos» es cada deuda pagando solo su mínimo hasta terminar, sin pasarle nada a otra.
 */

import { puntoEnLienzo, type PuntoExplorable } from "./explorar-v2";
import { mesQueLlega } from "./planes-metas-v2";

const MESES_LARGOS = [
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

/** El lienzo del gráfico del mockup: 318 × 120, el saldo de hoy en 14 y el cero en 110. */
export const LIENZO_DE_DEUDAS = { x0: 6, x1: 312, tope: 14, base: 110 } as const;
/** Los colores de las barras, en el orden del mockup; después sigue la paleta. */
const COLORES = ["var(--c5)", "var(--c2)", "var(--c4)", "var(--c3)", "var(--c6)"] as const;

const r1 = (n: number) => Math.round(n * 10) / 10;
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

/** «Jun 2028»: el mes que cae `meses` después de hoy, como titular. */
const mesTitular = (hoyISO: string, meses: number) => mayuscula(mesQueLlega(hoyISO, meses));
/** «Jun 28»: lo mismo, para el eje. */
function mesDelEje(hoyISO: string, meses: number): string {
  const [mes, anio] = mesQueLlega(hoyISO, meses).split(" ") as [string, string];
  return `${mayuscula(mes)} ${anio.slice(2)}`;
}
/** «agosto de 2027». */
function mesEnFrase(hoyISO: string, meses: number): string {
  const indice = Number(hoyISO.slice(5, 7)) - 1 + meses;
  return `${MESES_LARGOS[indice % 12]!} de ${Number(hoyISO.slice(0, 4)) + Math.floor(indice / 12)}`;
}

/** Una simulación, como la entrega `simulateStrategy`. */
export type SimulacionDeDeuda = { months: number; feasible: boolean; balances: number[] };

/**
 * «Pagando solo los mínimos»: cada deuda por su cuenta. Termina cuando termina la última, y el
 * saldo de cada mes es la suma de los de todas (la que ya salió suma cero).
 */
export function soloLosMinimos(cadaUna: SimulacionDeDeuda[]): SimulacionDeDeuda {
  const months = Math.max(0, ...cadaUna.map((s) => s.months));
  return {
    months,
    feasible: cadaUna.every((s) => s.feasible),
    balances: Array.from({ length: months + 1 }, (_, mes) =>
      cadaUna.reduce((s, sim) => s + (sim.balances[mes] ?? 0), 0),
    ),
  };
}

export type TarjetaDeDeuda = {
  id: string;
  nombre: string;
  saldo: string;
  /** Cuánto de lo que se pidió ya se pagó, 0–100; `null` si no se sabe cuánto se pidió. */
  pagado: number | null;
  color: string;
  /** «1.º · 38 % anual»; la primera es la que se ataca y va en rojo. */
  orden: string;
  primera: boolean;
  /** «₡95.000 al mes · sale en ago 2027». */
  detalle: string;
};

export type PlanesDeudasV2 = {
  /** «2 deudas · ₡4.490.000». */
  ojo: string;
  /** «Jun 2028»; `null` si con lo que hoy se paga la deuda no termina. */
  libreEn: string | null;
  veredicto: { texto: string; tono: "pos" | "info" | "aviso" };
  grafico: {
    /** El trazo del plan y su área. */
    linea: string;
    area: string;
    /** El trazo punteado de los mínimos, desde donde se separa del plan; `null` si no se separa. */
    minimos: string | null;
    /** Donde sale la primera deuda (si no es la última) y donde termina el plan. */
    puntos: { x: number; y: number; r: number }[];
    descripcion: string;
    eje: { texto: string; fin: boolean }[];
    /** Cada mes del eje, para explorarlo con el dedo: «Mar 28 · ₡900.000 · mín. ₡1.570.000». */
    explorar: PuntoExplorable[];
    /** «En agosto de 2027 sale … y su pago pasa completo a …»; `null` con una sola deuda. */
    nota: string | null;
  } | null;
  deudas: TarjetaDeDeuda[];
  /** Lo que explica el «?» del titular: cómo sale la fecha. */
  comoSeCalcula: string;
  /** Lo que se dice si no hay deudas; `null` si hay. */
  vacio: { titulo: string; nota: string } | null;
};

/** En qué orden se atacan, dicho en una frase. */
const ORDEN_EN_PALABRAS: Record<string, string> = {
  avalancha: "primero la de tasa más alta",
  bola_nieve: "primero la de saldo más chico",
  hibrido: "primero las dos de saldo más chico y después por tasa",
};

export function planesDeudasV2(
  entrada: {
    hoyISO: string;
    /** El método con el que se ordenaron: `avalancha`, `bola_nieve` o `hibrido`. */
    metodo: string;
    /** Las deudas con saldo, en el orden en que se atacan. */
    deudas: {
      id: string;
      nombre: string;
      saldo: number;
      /** Lo que se pidió, si se sabe. */
      original: number | null;
      /** % anual. */
      tasa: number;
      /** Lo que hoy se paga por mes. */
      cuota: number;
    }[];
    /** El plan, y en qué mes sale cada deuda. */
    plan: SimulacionDeDeuda & { salidas: { id: string; mes: number }[] };
    minimos: SimulacionDeDeuda;
  },
  fmt: (n: number) => string,
  /** «38», «12,5»: la tasa con la puntuación de la casa. */
  fmtTasa: (n: number) => string,
): PlanesDeudasV2 {
  const e = entrada;
  const n = e.deudas.length;
  const total = e.deudas.reduce((s, d) => s + d.saldo, 0);
  const salida = new Map(e.plan.salidas.map((s) => [s.id, s.mes]));
  const comoSeCalcula =
    `Es el mes en que sale la última deuda si cada mes pagás lo de hoy y, cuando una sale, su ` +
    `cuota pasa completa a la siguiente (${ORDEN_EN_PALABRAS[e.metodo] ?? ORDEN_EN_PALABRAS.avalancha!}). ` +
    `«Solo los mínimos» es cada deuda pagando su mínimo, sin pasarle nada a otra. ` +
    `Supone que las tasas no cambian.`;

  if (n === 0)
    return {
      ojo: "Sin deudas",
      libreEn: null,
      veredicto: { texto: "No hay deudas registradas", tono: "pos" },
      grafico: null,
      deudas: [],
      comoSeCalcula,
      vacio: {
        titulo: "Sin deudas",
        nota: "Si tomás una, registrala acá y vas a ver cuándo terminás de pagarla.",
      },
    };

  // ── El titular ──────────────────────────────────────────────────────────────────────────
  const antes = e.minimos.months - e.plan.months;
  const veredicto: PlanesDeudasV2["veredicto"] = !e.plan.feasible
    ? { texto: "Con lo que hoy se paga, la deuda no baja", tono: "aviso" }
    : !e.minimos.feasible
      ? { texto: "Solo con los mínimos no terminaría nunca", tono: "pos" }
      : antes > 0
        ? {
            // De dos años en adelante se cuenta en años enteros, sin redondear hacia arriba.
            texto: `${
              antes >= 24
                ? `${Math.floor(antes / 12)} años`
                : `${antes} ${plural(antes, "mes", "meses")}`
            } antes que pagando solo los mínimos`,
            tono: "pos",
          }
        : { texto: "El mismo plazo que pagando los mínimos", tono: "info" };

  // ── Cómo baja lo que debés ──────────────────────────────────────────────────────────────
  let grafico: PlanesDeudasV2["grafico"] = null;
  if (e.plan.feasible && e.plan.months > 0 && total > 0) {
    const { x0, x1, tope, base } = LIENZO_DE_DEUDAS;
    const finMinimos = e.minimos.feasible ? e.minimos.months : e.plan.months;
    // El eje llega al semestre que cierra lo más largo de los dos (23 meses → 24), como el mockup.
    const horizonte = Math.max(6, Math.ceil(Math.max(e.plan.months, finMinimos) / 6) * 6);
    const x = (mes: number) => r1(x0 + ((x1 - x0) * mes) / horizonte);
    const y = (saldo: number) => r1(base - ((base - tope) * Math.max(0, saldo)) / total);
    // Un punto cada tanto (unos 24 a lo largo del eje) y siempre donde pasa algo: una deuda sale.
    const paso = Math.max(1, Math.round(horizonte / 24));
    const meses = (hasta: number, eventos: number[]) =>
      [
        ...new Set([
          ...Array.from({ length: Math.floor(hasta / paso) + 1 }, (_, i) => i * paso),
          ...eventos.filter((m) => m > 0 && m < hasta),
          hasta,
        ]),
      ].sort((a, b) => a - b);
    const trazo = (serie: number[], cuales: number[]) =>
      cuales.map((m, i) => `${i === 0 ? "M" : "L"}${x(m)} ${y(serie[m] ?? 0)}`).join("");

    const salidas = [...salida.values()];
    const delPlan = meses(e.plan.months, salidas);
    const linea = trazo(e.plan.balances, delPlan);

    const primera = Math.min(...salidas);
    const hayPrimera = n > 1 && Number.isFinite(primera) && primera < e.plan.months;

    // Los mínimos se dibujan desde donde se separan del plan: el mes en que sale la primera deuda
    // (ahí su cuota empieza a rodar, como en el mockup) o, si no, el mes anterior al primero en
    // que los dos saldos difieren.
    let separa: number | null = null;
    if (e.minimos.feasible)
      for (let m = 0; m <= e.minimos.months; m++)
        if ((e.minimos.balances[m] ?? 0) - (e.plan.balances[m] ?? 0) > total * 0.005) {
          separa = hayPrimera && Math.abs(primera - m) <= 1 ? primera : Math.max(0, m - 1);
          break;
        }
    const orden = e.deudas.map((d) => d.id);
    const laQueSale = e.deudas.find((d) => salida.get(d.id) === primera);
    const laQueSigue = e.deudas.find(
      (d) => (salida.get(d.id) ?? 0) > primera && orden.indexOf(d.id) >= 0,
    );

    grafico = {
      linea,
      area: `${linea}L${x(0)} ${base}Z`,
      // Arranca sobre el trazo del plan y sigue por el de los mínimos.
      minimos:
        separa !== null
          ? `M${x(separa)} ${y(e.plan.balances[separa] ?? 0)}` +
            meses(e.minimos.months, [])
              .filter((m) => m > separa!)
              .map((m) => `L${x(m)} ${y(e.minimos.balances[m] ?? 0)}`)
              .join("")
          : null,
      puntos: [
        ...(hayPrimera ? [{ x: x(primera), y: y(e.plan.balances[primera] ?? 0), r: 4 }] : []),
        { x: x(e.plan.months), y: base, r: 5 },
      ],
      descripcion:
        `Saldo total: con tu plan llega a cero en ${mesEnFrase(e.hoyISO, e.plan.months)}` +
        (e.minimos.feasible && antes > 0
          ? `; con los mínimos, en ${mesEnFrase(e.hoyISO, e.minimos.months)}`
          : ""),
      eje: [
        { texto: mesDelEje(e.hoyISO, 0), fin: false },
        ...(hayPrimera ? [{ texto: mesDelEje(e.hoyISO, primera), fin: false }] : []),
        { texto: mesDelEje(e.hoyISO, e.plan.months), fin: true },
        ...(horizonte > e.plan.months
          ? [{ texto: mesDelEje(e.hoyISO, horizonte), fin: false }]
          : []),
      ],
      explorar: Array.from({ length: horizonte + 1 }, (_, m) => m)
        .filter((m) => m % paso === 0 || m === e.plan.months || m === horizonte)
        .map((m) => {
          const plan = Math.max(0, e.plan.balances[m] ?? 0);
          const minimos = e.minimos.feasible ? Math.max(0, e.minimos.balances[m] ?? 0) : null;
          return puntoEnLienzo(
            String(m),
            x(m),
            y(plan),
            `${mesDelEje(e.hoyISO, m)} · ${fmt(plan)}` +
              (minimos !== null && Math.abs(minimos - plan) >= 1 ? ` · mín. ${fmt(minimos)}` : ""),
          );
        }),
      nota:
        laQueSale && laQueSigue
          ? `En ${mesEnFrase(e.hoyISO, primera)} sale «${laQueSale.nombre}» y su pago pasa completo a «${laQueSigue.nombre}».`
          : null,
    };
  }

  return {
    ojo: `${plural(n, "1 deuda", `${n} deudas`)} · ${fmt(total)}`,
    libreEn: e.plan.feasible ? mesTitular(e.hoyISO, e.plan.months) : null,
    veredicto,
    grafico,
    deudas: e.deudas.map((d, i) => {
      const mes = salida.get(d.id);
      return {
        id: d.id,
        nombre: d.nombre,
        saldo: fmt(d.saldo),
        pagado:
          d.original !== null && d.original > 0
            ? Math.min(100, Math.max(0, Math.round((1 - d.saldo / d.original) * 100)))
            : null,
        color: COLORES[i % COLORES.length]!,
        orden: `${i + 1}.º · ${fmtTasa(d.tasa)} % anual`,
        primera: i === 0,
        detalle:
          mes !== undefined
            ? `${fmt(d.cuota)} al mes · sale en ${mesQueLlega(e.hoyISO, mes)}`
            : `${fmt(d.cuota)} al mes`,
      };
    }),
    comoSeCalcula,
    vacio: null,
  };
}
