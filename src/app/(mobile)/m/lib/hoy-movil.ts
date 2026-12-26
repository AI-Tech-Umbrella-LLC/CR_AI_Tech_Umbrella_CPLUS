/**
 * Hoy móvil (pista M · M3): lo que el titular de `/m` ESCRIBE y DIBUJA, a partir del mismo
 * «libre para gastar» del panel web. Puro: el componente no decide un signo, una frase ni una
 * coordenada.
 *
 * La frase del veredicto NO se redacta acá: sale de `lecturaDelRitmo`, la misma que usan el
 * titular de Hoy · Panel y la trayectoria de Flujo · Gastos. Tres pantallas, una sola redacción.
 */
import {
  lecturaDelRitmo,
  sinIngresos,
  type LibreParaGastar,
  type PuntoDeRitmo,
  type TonoRitmo,
} from "@/modules/financial-base";

export type TrazosDelRitmo = {
  /** `d` del ritmo ideal, de día 1 a fin de mes. */
  ideal: string;
  /** `d` del gasto real, hasta hoy. */
  real: string;
  /** `d` del área bajo el real, cerrada contra la base. */
  area: string;
  /** Dónde va el punto de «hoy». */
  hoy: { x: number; y: number };
  /**
   * `d` de la proyección: de hoy al cierre del mes si se sigue gastando al ritmo de hoy. Solo se
   * calcula cuando se pide (`conProyeccion`); `null` si el mes ya terminó o no hay ritmo que seguir.
   */
  proyeccion?: string | null;
};

export type HoyMovilVM = {
  etiqueta: string;
  /** El número grande, ya en positivo: el signo lo dice la etiqueta. */
  monto: number;
  frase: string;
  tono: TonoRitmo;
  /** «₡38.800 por día · quedan 13 días de diciembre», o `null` si no hay nada honesto que decir. */
  pie: string | null;
  /** `null` sin presupuesto o con el mes recién abierto: no hay ritmo que dibujar. */
  ritmo: (TrazosDelRitmo & { descripcion: string }) | null;
};

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

/** «diciembre» a partir de `2026-12-18`. Parsea la cadena: no depende de la zona del servidor. */
export function nombreDelMes(iso: string): string {
  return MESES[Number(iso.slice(5, 7)) - 1] ?? "este mes";
}

/** El lienzo del gráfico, en unidades del `viewBox`. */
export const LIENZO_RITMO = { ancho: 318, alto: 120, margen: 6, arriba: 14 } as const;

const n1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Los trazos del ritmo en el `viewBox`. La escala vertical la fija el MAYOR de los dos cierres
 * (el ideal al final del mes o el real de hoy): si el gasto ya pasó el presupuesto, el real no
 * puede salirse del dibujo por arriba.
 */
export function trazosDelRitmo(
  ritmo: PuntoDeRitmo[],
  hoy: number,
  { conProyeccion = false }: { conProyeccion?: boolean } = {},
): TrazosDelRitmo | null {
  const dias = ritmo.length;
  const reales = ritmo.filter((p) => p.real !== null);
  if (dias < 2 || reales.length === 0) return null;
  const { ancho, alto, margen, arriba } = LIENZO_RITMO;
  // A dónde llega el gasto al cierre si sigue al ritmo de hoy. Entra en la escala: si la
  // proyección pasa el presupuesto, tiene que verse pasándolo, no recortada contra el borde.
  const ultimoReal = reales[reales.length - 1]!;
  const cierre =
    conProyeccion && ultimoReal.dia < dias && (ultimoReal.real as number) > 0
      ? ((ultimoReal.real as number) / ultimoReal.dia) * dias
      : null;
  const tope = Math.max(
    ...ritmo.map((p) => p.ideal),
    ...reales.map((p) => p.real as number),
    cierre ?? 0,
  );
  if (!(tope > 0)) return null;

  const base = alto - 10;
  const x = (dia: number) => n1(margen + ((dia - 1) / (dias - 1)) * (ancho - 2 * margen));
  const y = (valor: number) => n1(base - (valor / tope) * (base - arriba));
  const linea = (pts: { dia: number; v: number }[]) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.dia)} ${y(p.v)}`).join("");

  const real = reales.map((p) => ({ dia: p.dia, v: p.real as number }));
  const ultimo = real[real.length - 1]!;
  const diaHoy = Math.min(Math.max(hoy, 1), ultimo.dia);
  return {
    ideal: linea(ritmo.map((p) => ({ dia: p.dia, v: p.ideal }))),
    real: linea(real),
    area: `${linea(real)}L${x(ultimo.dia)} ${base}L${x(real[0]!.dia)} ${base}Z`,
    hoy: { x: x(diaHoy), y: y(real.find((p) => p.dia === diaHoy)?.v ?? ultimo.v) },
    ...(conProyeccion
      ? {
          proyeccion:
            cierre === null ? null : `M${x(ultimo.dia)} ${y(ultimo.v)}L${x(dias)} ${y(cierre)}`,
        }
      : {}),
  };
}

export function hoyMovil(
  libre: LibreParaGastar,
  fmt: (n: number) => string,
  /** El día de hoy del usuario (`YYYY-MM-DD`): de ahí sale «quedan 13 días de diciembre». */
  hoyISO: string,
): HoyMovilVM {
  const mes = nombreDelMes(hoyISO);
  const { frase, tono } = lecturaDelRitmo(libre, fmt);
  const negativo = libre.monto < 0;
  // Sin ingresos cargados el negativo no es «te pasaste»: es todo lo gastado y comprometido.
  const sinIngreso = sinIngresos(libre);
  const sinPresupuesto = libre.veredicto === "sin_presupuesto";

  let pie: string | null = null;
  if (!sinPresupuesto && libre.monto > 0) {
    const d = libre.diasRestantes;
    pie =
      d <= 1
        ? `Es el último día de ${mes}`
        : `${fmt(libre.porDia)} por día · quedan ${d} días de ${mes}`;
  }

  const trazos =
    sinPresupuesto || libre.veredicto === "mes_recien_abierto"
      ? null
      : trazosDelRitmo(libre.ritmo, libre.hoy);
  const presupuesto = libre.ritmo[libre.ritmo.length - 1]?.ideal ?? 0;

  return {
    etiqueta: sinIngreso
      ? "Gastado y comprometido"
      : negativo
        ? "Te pasaste por"
        : "Libre para gastar",
    monto: Math.abs(libre.monto),
    frase,
    tono,
    pie,
    ritmo: trazos
      ? {
          ...trazos,
          descripcion:
            `Ritmo del mes: llevás ${fmt(libre.gastoAHoy)} gastados al día ${libre.hoy} ` +
            `de ${libre.diasDelMes}, de ${fmt(presupuesto)} presupuestados. ${frase}`,
        }
      : null,
  };
}
