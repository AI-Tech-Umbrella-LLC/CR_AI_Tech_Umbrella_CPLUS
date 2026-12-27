/**
 * Día de pago (H-08): repartir un ingreso entre los sobres, los fondos y las metas. Puro: ni red, ni
 * base, ni textos de pantalla. Entra el ingreso y lo que le falta este mes a cada destino; sale un
 * reparto sugerido y las cuentas que la hoja muestra mientras la persona ajusta.
 *
 * Tres reglas:
 *
 *  - **Cada destino se escribe en SU moneda** (la que guarda la acción de aporte). La cuenta de
 *    «cuánto queda» va en la moneda del ingreso, con las tasas de la app. Sin tasa no hay
 *    equivalencia, y ese destino no se ofrece: `convertCurrency` devolvería el monto sin convertir.
 *  - **Nunca se pasa del ingreso.** Lo sugerido se redondea siempre hacia abajo.
 *  - **Orden de la sugerencia:** primero lo que falta de los sobres, después los fondos y al final
 *    las metas. Al grupo que no alcanza se le reparte lo que queda en proporción.
 */
import { convertCurrency, isCryptoCurrency } from "@/lib/fx";

export type TipoDeDestino = "sobre" | "fondo" | "meta";

/** El orden en que se cubren los grupos. */
export const ORDEN_DE_GRUPOS: readonly TipoDeDestino[] = ["sobre", "fondo", "meta"];

export type IngresoARepartir = {
  nombre: string;
  monto: number;
  moneda: string;
  /** `YYYY-MM-DD`. */
  fecha: string;
};

export type Destino = {
  id: string;
  tipo: TipoDeDestino;
  nombre: string;
  /** La moneda del destino: en ella se escribe y se guarda. */
  moneda: string;
  /** Lo planeado para el mes: el límite del sobre o el aporte mensual del fondo o la meta. */
  plan: number;
  /** Lo que falta este mes, en su moneda; 0 si ya está cubierto o no tiene plan. */
  falta: number;
  /**
   * Los aportes que ya tiene este mes (solo fondos y metas). Con ellos se comprueba si un aporte
   * sin respuesta llegó a guardarse, antes de volver a mandarlo.
   */
  aportes: readonly AporteHecho[];
};

/** Un aporte que ya está guardado. */
export type AporteHecho = { id: string; monto: number; moneda: string };

/** Unidades de cada moneda por 1 USD, solo las que hacen falta. */
export type Tasas = Record<string, number>;

/** Lo que va a cada destino, en la moneda del destino. Sin entrada es cero. */
export type Montos = Readonly<Record<string, number>>;

const centavos = (n: number) => Math.round(n * 100) / 100;
/** Hacia abajo, a céntimos. El épsilon evita que 70 × 0,1 baje de 7 a 6,99. */
const abajo = (n: number, decimales: number) => {
  const escala = 10 ** decimales;
  return Math.floor(n * escala + 1e-6) / escala;
};
/** Colones y pesos colombianos se sugieren sin céntimos; las demás monedas, con dos decimales. */
const decimalesAlSugerir = (moneda: string) => (moneda === "CRC" || moneda === "COP" ? 0 : 2);

/**
 * Una cripto no se reparte: las metas guardan dos decimales, y ahí un aporte en bitcoin quedaría en
 * cero.
 */
export const sePuedeRepartir = (moneda: string) => !isCryptoCurrency(moneda);

/** `monto` de una moneda en otra, o `null` si no hay cómo convertirlo. */
export function equivale(monto: number, de: string, a: string, tasas: Tasas): number | null {
  if (!sePuedeRepartir(de) || !sePuedeRepartir(a)) return null;
  if (de === a) return monto;
  if (!(tasas[de]! > 0) || !(tasas[a]! > 0)) return null;
  return convertCurrency(monto, de, a, tasas);
}

/** Lo que le falta a un sobre para quedar cubierto: su límite menos lo que ya se gastó. */
export function faltaDelSobre(limite: number, gastado: number): number {
  return limite > 0 ? centavos(Math.max(0, limite - Math.max(0, gastado))) : 0;
}

/**
 * Lo que le falta al aporte del mes de un fondo o una meta. No pasa de lo que falta para llegar a
 * su objetivo: la última cuota puede ser más chica que las demás.
 */
export function faltaDelAporte(p: {
  aporteMensual: number;
  aportadoEsteMes: number;
  ahorrado: number;
  /** 0 o menos si no tiene objetivo. */
  objetivo: number;
}): number {
  const delMes = Math.max(0, p.aporteMensual - Math.max(0, p.aportadoEsteMes));
  const delObjetivo = p.objetivo > 0 ? Math.max(0, p.objetivo - p.ahorrado) : Infinity;
  return centavos(Math.min(delMes, delObjetivo));
}

/** Los destinos a los que se les puede repartir este ingreso, y los que no tienen conversión. */
export function separarPorConversion(
  ingreso: Pick<IngresoARepartir, "moneda">,
  destinos: readonly Destino[],
  tasas: Tasas,
): { repartibles: Destino[]; sinConversion: Destino[] } {
  const repartibles: Destino[] = [];
  const sinConversion: Destino[] = [];
  for (const d of destinos)
    (equivale(1, d.moneda, ingreso.moneda, tasas) === null ? sinConversion : repartibles).push(d);
  return { repartibles, sinConversion };
}

/** El reparto que propone la app. Solo trae los destinos que reciben algo. */
export function sugerirReparto(
  ingreso: Pick<IngresoARepartir, "monto" | "moneda">,
  destinos: readonly Destino[],
  tasas: Tasas,
): Record<string, number> {
  const salida: Record<string, number> = {};
  let queda = Math.max(0, ingreso.monto);

  for (const tipo of ORDEN_DE_GRUPOS) {
    const grupo = destinos.flatMap((d) => {
      const enIngreso =
        d.tipo === tipo && d.falta > 0 ? equivale(d.falta, d.moneda, ingreso.moneda, tasas) : null;
      return enIngreso === null ? [] : [{ d, enIngreso }];
    });
    const total = grupo.reduce((s, g) => s + g.enIngreso, 0);
    if (!(total > 0)) continue;

    if (total <= queda) {
      for (const g of grupo) salida[g.d.id] = g.d.falta;
      queda -= total;
      continue;
    }

    // No alcanza: en proporción a lo que falta, y lo que suelta el redondeo va al que más pide.
    const parte = queda / total;
    for (const g of grupo) {
      const monto = abajo(g.d.falta * parte, decimalesAlSugerir(g.d.moneda));
      if (monto > 0) salida[g.d.id] = monto;
      queda -= equivale(monto, g.d.moneda, ingreso.moneda, tasas) ?? 0;
    }
    const mayor = grupo.reduce((a, b) => (b.enIngreso > a.enIngreso ? b : a)).d;
    const resto = equivale(Math.max(0, queda), ingreso.moneda, mayor.moneda, tasas) ?? 0;
    const conResto = abajo(
      Math.min(mayor.falta, (salida[mayor.id] ?? 0) + resto),
      decimalesAlSugerir(mayor.moneda),
    );
    if (conResto > 0) salida[mayor.id] = conResto;
    // Los grupos que siguen no reciben nada: ya no queda.
    break;
  }
  return salida;
}

export type EstadoDelReparto = {
  /** Todo en la moneda del ingreso, a céntimos. */
  porGrupo: Record<TipoDeDestino, number>;
  asignado: number;
  /** Lo que queda sin asignar; 0 si se pasó. */
  queda: number;
  /** Lo que se pasó del ingreso; 0 si no. */
  exceso: number;
};

/** Cuánto va asignado y cuánto queda del ingreso con estos montos. */
export function estadoDelReparto(
  ingreso: Pick<IngresoARepartir, "monto" | "moneda">,
  destinos: readonly Destino[],
  montos: Montos,
  tasas: Tasas,
): EstadoDelReparto {
  const grupos: Record<TipoDeDestino, number> = { sobre: 0, fondo: 0, meta: 0 };
  for (const d of destinos)
    grupos[d.tipo] += equivale(montos[d.id] ?? 0, d.moneda, ingreso.moneda, tasas) ?? 0;
  const diferencia = centavos(ingreso.monto - grupos.sobre - grupos.fondo - grupos.meta);
  return {
    porGrupo: {
      sobre: centavos(grupos.sobre),
      fondo: centavos(grupos.fondo),
      meta: centavos(grupos.meta),
    },
    asignado: centavos(ingreso.monto - diferencia),
    queda: Math.max(0, diferencia),
    exceso: Math.max(0, -diferencia),
  };
}

export type AporteARegistrar = {
  id: string;
  nombre: string;
  monto: number;
  moneda: string;
  /** Los aportes de este mes que ya estaban antes de confirmar. */
  previos: readonly string[];
};

/**
 * Lo que se va a guardar: un aporte por cada fondo o meta con monto. Los sobres no están: su límite
 * es un tope de gasto, no plata apartada, y no hay dónde guardar «esto es para este sobre».
 */
export function aportesARegistrar(
  destinos: readonly Destino[],
  montos: Montos,
): AporteARegistrar[] {
  return destinos.flatMap((d) => {
    const monto = centavos(montos[d.id] ?? 0);
    return d.tipo !== "sobre" && monto > 0
      ? [
          {
            id: d.id,
            nombre: d.nombre,
            monto,
            moneda: d.moneda,
            previos: d.aportes.map((a) => a.id),
          },
        ]
      : [];
  });
}
