/**
 * Hoy · Panel de `/m` v2 — todo lo que la pantalla del mockup `Main.dc.html` ESCRIBE y DIBUJA.
 * Puro: el componente solo pone cada valor en el marcado del mockup.
 *
 * El titular (cifra, veredicto, «por día · quedan N días») es el de `hoyMovil`, que ya usa el
 * mismo «libre para gastar» del panel web. Acá se suma lo que le faltaba al mockup: la
 * proyección del ritmo, los días del eje, las tres cifras y el ojo de la cabecera.
 */
import { currencySymbol, formatDecimal, formatMoney } from "@/lib/format";
import type { LibreParaGastar } from "@/modules/financial-base";

import {
  LIENZO_RITMO,
  hoyMovil,
  trazosDelRitmo,
  type HoyMovilVM,
  type TrazosDelRitmo,
} from "./hoy-movil";

export type CifraDeHoy = { etiqueta: string; valor: string; detalle: string };

export type HoyPanelV2 = Omit<HoyMovilVM, "ritmo"> & {
  /** «Jue 18 dic». */
  ojo: string;
  ritmo:
    | (TrazosDelRitmo & {
        descripcion: string;
        /** Los días al pie del gráfico; `hoy` marca el de hoy («18 · hoy»). */
        eje: { texto: string; hoy: boolean }[];
        /** Lo que dice cada día al arrastrar sobre el gráfico, del 1 a hoy. */
        exploracion: DiaDelRitmo[];
      })
    | null;
  /** Ingreso · Gastado · Compromisos, en ese orden. */
  cifras: [CifraDeHoy, CifraDeHoy, CifraDeHoy];
};

/** Un día del gráfico al explorarlo con el dedo (`scrub` del mockup `Movimiento.dc.html`). */
export type DiaDelRitmo = {
  dia: number;
  /** Dónde va el cursor, en % del ancho del gráfico. */
  izquierda: number;
  /** Dónde va la etiqueta: sigue al cursor, pero entre el 40 y el 60 % para no salirse. */
  etiqueta: number;
  /** «Día 12 · ₡560.000 · ideal ₡540.000». */
  texto: string;
};

/** Entre qué % del ancho se mueve la etiqueta, como en el mockup. */
export const ETIQUETA_DEL_RITMO = { desde: 40, hasta: 60 } as const;

/**
 * Lo que se lee al arrastrar sobre «Ritmo del mes»: un punto por cada día que ya pasó, con lo
 * gastado hasta ese día y lo que marcaba el ritmo ideal. Los días que no llegaron no se exploran.
 */
export function exploracionDelRitmo(
  ritmo: LibreParaGastar["ritmo"],
  fmt: (n: number) => string,
): DiaDelRitmo[] {
  const { ancho, margen } = LIENZO_RITMO;
  const dias = ritmo.length;
  if (dias < 2) return [];
  return ritmo.flatMap((p) => {
    if (p.real === null) return [];
    const izquierda = r1(
      ((margen + ((p.dia - 1) / (dias - 1)) * (ancho - 2 * margen)) / ancho) * 100,
    );
    return [
      {
        dia: p.dia,
        izquierda,
        etiqueta: Math.min(ETIQUETA_DEL_RITMO.hasta, Math.max(ETIQUETA_DEL_RITMO.desde, izquierda)),
        texto: `Día ${p.dia} · ${fmt(p.real)} · ideal ${fmt(p.ideal)}`,
      },
    ];
  });
}

const r1 = (n: number) => Math.round(n * 10) / 10;

const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;
// «set», como en los mockups y en el habla de Costa Rica.
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];

/** «Jue 18 dic» a partir de `2026-12-18`. En UTC: la fecha ya viene en la zona del usuario. */
export function ojoDeHoy(hoyISO: string): string {
  const [a, m, d] = hoyISO.split("-").map(Number) as [number, number, number];
  const dia = DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()] ?? "";
  return `${dia} ${d} ${MESES[m - 1] ?? ""}`.trim();
}

/**
 * Una cuenta que todavía no tiene nada que leer: ni ingreso esperado, ni gasto, ni presupuesto.
 * El mockup dibuja una cuenta en marcha; a quien recién llega le corresponde la pantalla que lo
 * lleva a configurar, no un panel de ceros.
 */
export function cuentaSinDatos(
  libre: Pick<LibreParaGastar, "ingresoEsperado" | "gastoAHoy" | "veredicto">,
): boolean {
  return (
    libre.veredicto === "sin_presupuesto" && !(libre.ingresoEsperado > 0) && !(libre.gastoAHoy > 0)
  );
}

/**
 * El veredicto como lo escribe el mockup: una etiqueta dentro de una píldora, no una oración.
 * «₡38.000 por debajo del ritmo ideal», sin «Vas» adelante ni punto al final. La decisión y el
 * importe siguen saliendo de `lecturaDelRitmo`; acá solo cambia la forma.
 */
export function veredictoEnPildora(frase: string): string {
  return frase.replace(/^Vas (?=\S+ por (?:encima|debajo) )/, "").replace(/\.$/, "");
}

/**
 * Un número con la puntuación de la casa (miles con punto, decimales con coma) y HASTA `decimales`
 * decimales: los ceros de relleno se van («2», no «2,00»; «1,5», no «1,50»).
 */
function sinCerosDeRelleno(n: number, decimales: number): string {
  return formatDecimal(n, decimales).replace(/,(\d*?)0+$/, (_, resto: string) =>
    resto ? `,${resto}` : "",
  );
}

/**
 * Una cifra en poco espacio, como la escribe el mockup: «₡1,85 M», «₡920 mil», «₡8.500».
 * Millones con hasta dos decimales, miles sin decimales, lo chico entero. Lo que al redondear
 * a miles daría «1.000 mil» ya se escribe en millones.
 */
export function cifraCorta(monto: number, moneda: string): string {
  const abs = Math.abs(monto);
  if (abs < 10_000) return formatMoney(monto, moneda, 0);
  const signo = monto < 0 ? "−" : "";
  const simbolo = currencySymbol(moneda);
  return abs >= 999_500
    ? `${signo}${simbolo}${sinCerosDeRelleno(abs / 1_000_000, 2)} M`
    : `${signo}${simbolo}${sinCerosDeRelleno(abs / 1_000, 0)} mil`;
}

/**
 * Los días al pie del gráfico: 1, 10, 25 y el último, con hoy en su lugar. Si hoy cae a dos días
 * o menos de uno de esos, lo reemplaza —«18 · hoy» en vez de dos números encimados.
 */
export function ejeDelRitmo(hoy: number, dias: number): { texto: string; hoy: boolean }[] {
  const fijos = [1, 10, 25, dias].filter((d, i, a) => d <= dias && a.indexOf(d) === i);
  const sinVecinos = fijos.filter((d) => Math.abs(d - hoy) > 2);
  return [...sinVecinos, hoy]
    .sort((a, b) => a - b)
    .map((d) => ({ texto: d === hoy ? `${d} · hoy` : String(d), hoy: d === hoy }));
}

export function hoyPanelV2(
  libre: LibreParaGastar,
  fmt: (n: number) => string,
  hoyISO: string,
): HoyPanelV2 {
  const base = hoyMovil(libre, fmt, hoyISO);
  const trazos = base.ritmo
    ? trazosDelRitmo(libre.ritmo, libre.hoy, { conProyeccion: true })
    : null;
  const pendientes = libre.compromisos.filter((c) => c.pendiente > 0).length;

  return {
    ...base,
    frase: veredictoEnPildora(base.frase),
    ojo: ojoDeHoy(hoyISO),
    ritmo:
      base.ritmo && trazos
        ? {
            ...trazos,
            descripcion: base.ritmo.descripcion,
            eje: ejeDelRitmo(libre.hoy, libre.diasDelMes),
            exploracion: exploracionDelRitmo(libre.ritmo, fmt),
          }
        : null,
    cifras: [
      {
        etiqueta: "Ingreso",
        valor: cifraCorta(libre.ingresoEsperado, libre.moneda),
        detalle: "esperado",
      },
      { etiqueta: "Gastado", valor: cifraCorta(libre.gastoAHoy, libre.moneda), detalle: "a hoy" },
      {
        etiqueta: "Compromisos",
        valor: cifraCorta(libre.compromisosPendientes, libre.moneda),
        detalle:
          pendientes === 0
            ? "al día"
            : pendientes === 1
              ? "1 pendiente"
              : `${pendientes} pendientes`,
      },
    ],
  };
}

/**
 * Un asistente de configuración como lo muestra Hoy · Panel v2 mientras la cuenta no tiene datos.
 * Antes, una cuenta vacía caía en la pantalla anterior (encabezado, hub y carrusel): quien
 * descargaba la app veía primero la interfaz vieja. Ahora ve el mismo armazón v2 con los cuatro
 * asistentes adentro.
 */
export type PasoDeArranqueV2 = {
  id: string;
  titulo: string;
  proposito: string;
  href: string;
  /** «Sin empezar», «2 de 5» o «Listo». */
  estado: string;
  listo: boolean;
};

export type ArranqueDeHoyV2 = {
  pasos: PasoDeArranqueV2[];
  /** El primer asistente sin terminar: a donde lleva el botón. `null` si están todos listos. */
  siguiente: PasoDeArranqueV2 | null;
  /** «Empezar con Presupuesto» o «Seguir con Control». `null` si no hay siguiente. */
  boton: string | null;
};

type ProgresoDeAsistente = {
  id: string;
  title: string;
  purpose: string;
  mobileHref: string;
  done: number;
  total: number;
  status: "sin_empezar" | "en_curso" | "listo";
};

/** Los cuatro asistentes, en su orden, con el estado escrito como lo lee la persona. */
export function arranqueDeHoyV2(progreso: readonly ProgresoDeAsistente[]): ArranqueDeHoyV2 {
  const pasos = progreso.map((p): PasoDeArranqueV2 => ({
    id: p.id,
    titulo: p.title,
    proposito: p.purpose,
    href: p.mobileHref,
    estado:
      p.status === "listo"
        ? "Listo"
        : p.status === "sin_empezar"
          ? "Sin empezar"
          : `${p.done} de ${p.total}`,
    listo: p.status === "listo",
  }));
  const siguiente = pasos.find((p) => !p.listo) ?? null;
  const boton = siguiente
    ? `${siguiente.estado === "Sin empezar" ? "Empezar" : "Seguir"} con ${siguiente.titulo}`
    : null;
  return { pasos, siguiente, boton };
}
