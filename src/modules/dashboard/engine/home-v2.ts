/**
 * Hoy · Panel (Home v2) — la parte pura: de «libre para gastar» y los KPIs del panel a lo que la
 * pantalla escribe. El componente no decide un signo, un tono ni una frase: los recibe.
 *
 * La pantalla contesta una pregunta en el titular —«¿cuánto puedo gastar sin desviarme?»— y debajo
 * las tres que la explican. Todo lo que es texto sale de acá para que se pueda probar sin navegador.
 */
import type { LibreParaGastar } from "@/modules/financial-base";
import type { DashboardKpis } from "@/modules/dashboard/engine/kpis";

export type TonoHoy = "pos" | "neg" | "aviso" | "neutro";

export type PuntoRitmoHoy = { x: string; Ideal: number; Real?: number };

export type TitularHoyVM = {
  /** `flujo` cuando no hay presupuesto de gasto: sin él «libre para gastar» no tiene contra qué. */
  modo: "libre" | "flujo";
  etiqueta: string;
  valor: number;
  moneda: string;
  frase: string;
  tono: TonoHoy;
  /** Lo libre por día, o `null` cuando no aplica. */
  nota: string | null;
  /** Los tres términos, para el tooltip de la fórmula. `null` en modo `flujo`. */
  formula: { ingreso: number; gasto: number; compromisos: number } | null;
  /** Vacío cuando no hay ritmo que dibujar (sin presupuesto). */
  ritmo: PuntoRitmoHoy[];
  hoy: number;
};

type Formato = (n: number) => string;

const dias = (n: number) => (n === 1 ? "queda 1 día" : `quedan ${n} días`);

export function titularDeHoy(
  libre: LibreParaGastar | null,
  kpis: DashboardKpis,
  fmt: Formato,
): TitularHoyVM | null {
  if (!libre) return null;

  if (libre.veredicto === "sin_presupuesto") {
    const flujo = kpis.flujo;
    return {
      modo: "flujo",
      etiqueta: "Flujo del mes",
      valor: flujo ? flujo.real : libre.monto,
      moneda: libre.moneda,
      frase:
        "Este mes no tiene presupuesto de gasto. Repartilo y acá vas a ver cuánto te queda libre.",
      tono: "aviso",
      nota: null,
      formula: null,
      ritmo: [],
      hoy: libre.hoy,
    };
  }

  const abs = fmt(Math.abs(libre.desvio));
  let frase: string;
  let tono: TonoHoy;
  if (libre.monto < 0) {
    frase = `Ya gastaste o comprometiste ${fmt(-libre.monto)} más de lo que entra este mes.`;
    tono = "neg";
  } else if (libre.veredicto === "mes_recien_abierto") {
    frase = "Mes recién iniciado: todavía no hay ritmo que medir.";
    tono = "neutro";
  } else if (libre.veredicto === "por_encima") {
    frase = `Vas ${abs} por encima del ritmo ideal.`;
    tono = "aviso";
  } else if (libre.veredicto === "por_debajo") {
    frase = `Vas ${abs} por debajo del ritmo ideal.`;
    tono = "pos";
  } else {
    frase = "Vas al ritmo del mes.";
    tono = "pos";
  }

  return {
    modo: "libre",
    etiqueta: "Libre para gastar este mes",
    valor: libre.monto,
    moneda: libre.moneda,
    frase,
    tono,
    nota: libre.monto > 0 ? `${fmt(libre.porDia)} por día · ${dias(libre.diasRestantes)}` : null,
    formula: {
      ingreso: libre.ingresoEsperado,
      gasto: libre.gastoAHoy,
      compromisos: libre.compromisosPendientes,
    },
    ritmo: libre.ritmo.map((p) =>
      p.real === null
        ? { x: String(p.dia), Ideal: p.ideal }
        : { x: String(p.dia), Ideal: p.ideal, Real: p.real },
    ),
    hoy: libre.hoy,
  };
}

export type TarjetaContextoHoy = {
  clave: "patrimonio" | "flujo" | "compromisos";
  etiqueta: string;
  /** Ya formateado. «—» cuando la fuente no cargó: nunca un cero inventado. */
  valor: string;
  detalle: string;
  tono: TonoHoy;
  href: string;
};

const conSigno = (n: number, fmt: Formato) => `${n >= 0 ? "+" : "−"}${fmt(Math.abs(n))}`;

/** Las tres tarjetas que explican el titular: ¿me hago más rico?, ¿cómo va el mes?, ¿qué viene? */
export function contextoDeHoy(
  libre: LibreParaGastar | null,
  kpis: DashboardKpis,
  fmt: Formato,
): TarjetaContextoHoy[] {
  const p = kpis.patrimonio;
  const patrimonio: TarjetaContextoHoy = !p
    ? {
        clave: "patrimonio",
        etiqueta: "Patrimonio neto",
        valor: "—",
        detalle: "No se pudo leer tu patrimonio ahora.",
        tono: "neutro",
        href: "/mi-rich-life",
      }
    : {
        clave: "patrimonio",
        etiqueta: "Patrimonio neto",
        valor: fmt(p.neto),
        detalle:
          p.velocidad === null
            ? "Aún sin un mes cerrado para comparar."
            : p.velocidadParcial
              ? `${conSigno(p.velocidad, fmt)} en lo que va del mes, todavía en curso.`
              : `${conSigno(p.velocidad, fmt)} frente al cierre anterior.`,
        // Un mes en curso no se juzga: el número puede darse vuelta antes del cierre.
        tono:
          p.velocidad === null || p.velocidadParcial ? "neutro" : p.velocidad >= 0 ? "pos" : "neg",
        href: "/mi-rich-life",
      };

  const f = kpis.flujo;
  const flujo: TarjetaContextoHoy = !f
    ? {
        clave: "flujo",
        etiqueta: "Flujo del mes",
        valor: "—",
        detalle: "No se pudo leer el flujo del mes ahora.",
        tono: "neutro",
        href: "/mi-base-financiera",
      }
    : {
        clave: "flujo",
        etiqueta: "Flujo del mes",
        valor: conSigno(f.real, fmt),
        detalle: `Entró ${fmt(f.realIngreso)} y salió ${fmt(f.realGasto)}. Plan: ${conSigno(f.plan, fmt)}.`,
        tono: f.real >= 0 ? "pos" : "neg",
        href: "/mi-base-financiera",
      };

  const pendientes = libre ? libre.compromisos.filter((c) => c.pendiente > 0) : [];
  const compromisos: TarjetaContextoHoy = !libre
    ? {
        clave: "compromisos",
        etiqueta: "Compromisos del mes",
        valor: "—",
        detalle: "No se pudieron leer tus compromisos ahora.",
        tono: "neutro",
        href: "/gastos",
      }
    : {
        clave: "compromisos",
        etiqueta: "Compromisos del mes",
        valor: fmt(libre.compromisosPendientes),
        detalle:
          libre.compromisos.length === 0
            ? "No hay cuotas, aportes ni recurrentes en el presupuesto de este mes."
            : pendientes.length === 0
              ? "Todo lo comprometido de este mes ya está pagado."
              : pendientes.length === 1
                ? `Falta 1 pago: ${pendientes[0]!.nombre}.`
                : `Faltan ${pendientes.length} pagos. El mayor: ${[...pendientes].sort((a, b) => b.pendiente - a.pendiente)[0]!.nombre}.`,
        tono: "neutro",
        href: "/gastos",
      };

  return [patrimonio, flujo, compromisos];
}
