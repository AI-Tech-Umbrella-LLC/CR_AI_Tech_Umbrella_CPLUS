/**
 * Ingresos, leídos: cuánto entró contra lo esperado, de dónde, qué tan concentrado y estable es,
 * qué fue extraordinario y cómo viene el mes que sigue. Puro.
 *
 * Es la pantalla «Income Intelligence» del blueprint puesta en reglas. Cada una está escrita acá
 * con su umbral, porque ninguna es obvia y todas terminan en una palabra que la persona va a leer:
 *
 *  - **Estado de una fuente**: `recibido` desde el 99,5 % de lo esperado (un redondeo del banco no
 *    es «parcial»), `de_mas` por encima del 105 %, `parcial` si entró algo, `pendiente` si nada.
 *    Lo que entró sin estar esperado es `no_esperado`.
 *  - **Extraordinario**: una fuente sin recurrencia, o una que este mes trajo más del DOBLE de su
 *    propio promedio (hacen falta al menos dos meses de historia de esa fuente para compararla).
 *  - **Estabilidad**: el coeficiente de variación (σ/μ) del ingreso total de los últimos 6 a 12
 *    meses CERRADOS: menos de 0,10 es `estable`, menos de 0,25 `variable`, más es `irregular`.
 *    Con menos de tres meses no se opina: `sin_historia`. El primer mes no cuenta si la persona
 *    empezó a usar la app cuando ya había arrancado: está incompleto.
 *  - **Concentración**: la parte del ingreso real que trae la fuente principal.
 *  - **Próximo mes**: lo recurrente agendado más la media móvil de tres meses de lo variable. Es
 *    una ESTIMACIÓN y quien la pinta lo tiene que decir.
 *
 * El mes en curso nunca entra en promedios ni en estabilidad: está a medias.
 */

export type FuenteDeIngreso = {
  /** Identidad de la fuente a través de los meses (la plantilla recurrente, o su nombre). */
  clave: string;
  nombre: string;
  /** Lo esperado este mes, en la moneda de visualización. 0 si no se esperaba. */
  esperado: number;
  /** Lo recibido este mes. */
  real: number;
  /** Tiene recurrencia (no es un ingreso extraordinario declarado). */
  recurrente: boolean;
  /** El día en que entró lo de este mes (el último cobro), `YYYY-MM-DD`; `null` si no entró nada. */
  recibidoEl?: string | null;
  /**
   * El día en que se espera, `YYYY-MM-DD`: el que la fuente tiene agendado o, si no, el día en que
   * suele entrar. `null` si no hay de dónde sacarlo. El motor no lo usa: viaja hasta la pantalla.
   */
  seEsperaEl?: string | null;
};

export type MesDeIngreso = {
  /** `YYYY-MM`. */
  mes: string;
  total: number;
  /** Recibido por fuente, con la misma `clave` que `FuenteDeIngreso`. */
  porFuente: Record<string, number>;
};

export type EstadoDeFuente = "recibido" | "de_mas" | "parcial" | "pendiente" | "no_esperado";
export type NivelDeEstabilidad = "estable" | "variable" | "irregular" | "sin_historia";

export type FuenteLeida = FuenteDeIngreso & {
  estado: EstadoDeFuente;
  /** Parte del ingreso REAL del mes, 0…1. */
  parte: number;
  /** Promedio mensual de esta fuente en los meses cerrados en que trajo algo; `null` sin historia. */
  promedio: number | null;
  extraordinario: boolean;
};

export type InteligenciaDeIngreso = {
  real: number;
  esperado: number;
  /** real − esperado. */
  diferencia: number;
  recurrente: { esperado: number; real: number };
  /** Lo que entró de fuentes sin recurrencia o sin fuente. */
  variable: number;
  /** Lo que este mes fue extraordinario (suma de las fuentes marcadas, más lo sin fuente). */
  extraordinario: number;
  fuentes: FuenteLeida[];
  /** Ingreso real que no está asociado a ninguna fuente. */
  sinFuente: number;
  concentracion: { fuentes: number; principal: { nombre: string; parte: number } | null };
  /** Promedio del ingreso total de los últimos 6 meses cerrados; `null` con menos de 3. */
  promedio6: number | null;
  estabilidad: { nivel: NivelDeEstabilidad; cv: number | null; meses: number };
  proximoMes: { estimado: number; recurrente: number; variable: number; mesesDeVariable: number };
};

export const INGRESO = {
  recibidoDesde: 0.995,
  deMasDesde: 1.05,
  vecesExtraordinario: 2,
  minMesesDeFuente: 2,
  cvEstable: 0.1,
  cvVariable: 0.25,
  minMesesEstabilidad: 3,
  maxMesesEstabilidad: 12,
  mesesPromedio: 6,
  mesesMediaVariable: 3,
} as const;

const round2 = (n: number) => Math.round(n * 100) / 100;
const suma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

export function estadoDeFuente(esperado: number, real: number): EstadoDeFuente {
  if (!(esperado > 0)) return real > 0 ? "no_esperado" : "pendiente";
  if (real >= esperado * INGRESO.deMasDesde) return "de_mas";
  if (real >= esperado * INGRESO.recibidoDesde) return "recibido";
  return real > 0 ? "parcial" : "pendiente";
}

export function estabilidadDe(totales: number[]): InteligenciaDeIngreso["estabilidad"] {
  const ultimos = totales.slice(-INGRESO.maxMesesEstabilidad);
  if (ultimos.length < INGRESO.minMesesEstabilidad)
    return { nivel: "sin_historia", cv: null, meses: ultimos.length };
  const media = suma(ultimos) / ultimos.length;
  if (!(media > 0)) return { nivel: "sin_historia", cv: null, meses: ultimos.length };
  const sigma = Math.sqrt(suma(ultimos.map((v) => (v - media) ** 2)) / ultimos.length);
  const cv = sigma / media;
  const nivel =
    cv < INGRESO.cvEstable ? "estable" : cv < INGRESO.cvVariable ? "variable" : "irregular";
  return { nivel, cv: Math.round(cv * 1000) / 1000, meses: ultimos.length };
}

export function leerIngresos({
  mes,
  fuentes,
  sinFuente = 0,
  historia,
  mesParcial = null,
}: {
  /** El mes que se lee, `YYYY-MM`. */
  mes: string;
  fuentes: FuenteDeIngreso[];
  /** Ingreso real del mes sin fuente asociada. */
  sinFuente?: number;
  /** Meses de historia, en cualquier orden. El mes leído y los posteriores se ignoran. */
  historia: MesDeIngreso[];
  /** El mes en que la persona empezó a usar la app, si no lo tiene entero. Solo sale de la estabilidad. */
  mesParcial?: string | null;
}): InteligenciaDeIngreso {
  const cerrados = historia.filter((h) => h.mes < mes).sort((a, b) => a.mes.localeCompare(b.mes));
  const libre = Math.max(0, sinFuente);
  const real = suma(fuentes.map((f) => Math.max(0, f.real))) + libre;
  const esperado = suma(fuentes.map((f) => Math.max(0, f.esperado)));

  const leidas: FuenteLeida[] = fuentes
    .map((f) => {
      const previos = cerrados.map((h) => h.porFuente[f.clave] ?? 0).filter((v) => v > 0);
      const promedio = previos.length > 0 ? suma(previos) / previos.length : null;
      const extraordinario =
        f.real > 0 &&
        (!f.recurrente ||
          (promedio !== null &&
            previos.length >= INGRESO.minMesesDeFuente &&
            f.real > promedio * INGRESO.vecesExtraordinario));
      return {
        ...f,
        estado: estadoDeFuente(f.esperado, f.real),
        parte: real > 0 ? Math.max(0, f.real) / real : 0,
        promedio: promedio === null ? null : round2(promedio),
        extraordinario,
      };
    })
    .sort(
      (a, b) =>
        b.real - a.real || b.esperado - a.esperado || a.nombre.localeCompare(b.nombre, "es"),
    );

  const recurrentes = leidas.filter((f) => f.recurrente);
  const conIngreso = leidas.filter((f) => f.real > 0);
  const principal = conIngreso[0];

  // Lo variable de cada mes cerrado: lo que no vino de una fuente que HOY es recurrente.
  const clavesRecurrentes = new Set(recurrentes.map((f) => f.clave));
  const variablePorMes = cerrados.map((h) =>
    Math.max(
      0,
      h.total -
        suma(
          Object.entries(h.porFuente)
            .filter(([clave]) => clavesRecurrentes.has(clave))
            .map(([, v]) => v),
        ),
    ),
  );
  const ventana = variablePorMes.slice(-INGRESO.mesesMediaVariable);
  const variableEstimado = ventana.length > 0 ? suma(ventana) / ventana.length : 0;
  const recurrenteAgendado = suma(recurrentes.map((f) => Math.max(0, f.esperado)));

  const totales = cerrados.map((h) => h.total);
  const seis = totales.slice(-INGRESO.mesesPromedio);

  return {
    real: round2(real),
    esperado: round2(esperado),
    diferencia: round2(real - esperado),
    recurrente: {
      esperado: round2(recurrenteAgendado),
      real: round2(suma(recurrentes.map((f) => Math.max(0, f.real)))),
    },
    variable: round2(
      suma(leidas.filter((f) => !f.recurrente).map((f) => Math.max(0, f.real))) + libre,
    ),
    extraordinario: round2(suma(leidas.filter((f) => f.extraordinario).map((f) => f.real)) + libre),
    fuentes: leidas,
    sinFuente: round2(libre),
    concentracion: {
      fuentes: conIngreso.length,
      principal: principal ? { nombre: principal.nombre, parte: principal.parte } : null,
    },
    promedio6: seis.length >= INGRESO.minMesesEstabilidad ? round2(suma(seis) / seis.length) : null,
    estabilidad: estabilidadDe(cerrados.filter((h) => h.mes !== mesParcial).map((h) => h.total)),
    proximoMes: {
      estimado: round2(recurrenteAgendado + variableEstimado),
      recurrente: round2(recurrenteAgendado),
      variable: round2(variableEstimado),
      mesesDeVariable: ventana.length,
    },
  };
}
