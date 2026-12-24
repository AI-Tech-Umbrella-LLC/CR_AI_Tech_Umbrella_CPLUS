/**
 * Ajustar un sobre desde Flujo · Sobre de `/m` v2, sin ir a la pantalla anterior: cambiarle el
 * límite del mes, o mover plata desde otro sobre que tenga espacio (el «Balancear» del mockup
 * `Movimiento.dc.html`: «Mover ₡8.500 de Ocio a Restaurantes»). Puro; lo usa la hoja.
 *
 * Todo va en la moneda PROPIA de cada sobre (`nativeBudget`/`nativeSpent` del frasco), que es la
 * que guarda `setEnvelopeBudgetAction`: por eso solo se mueve entre sobres de la misma moneda.
 */
import { parseMonto } from "@/lib/parse-monto";

export type SobreAjustable = {
  id: string;
  nombre: string;
  /** Límite del mes, en la moneda del sobre. */
  presupuesto: number;
  /** Lo gastado este mes, en la moneda del sobre. */
  gastado: number;
  moneda: string;
};

export type AjusteDelSobre = {
  sobre: SobreAjustable;
  /** Los otros sobres de gasto del mes, para mover desde alguno. */
  otros: SobreAjustable[];
  periodo: { mes: number; anio: number };
};

/** Las tres casillas de siempre para editar fuera de la ventana del día 1 al 5. */
export const CASILLAS_FUERA_DE_VENTANA = [
  "Entiendo que este presupuesto debió configurarse antes de iniciar el período.",
  "Entiendo que modificarlo afectará la precisión de mis métricas y análisis.",
  "Entiendo que solo debo usar esto cuando haya un cambio real en mis circunstancias.",
] as const;

const libreDe = (s: SobreAjustable) => Math.max(0, s.presupuesto - s.gastado);
const centavos = (n: number) => Math.round(n * 100) / 100;

/** Lo que el sobre lleva de más sobre su límite; 0 si no se pasó o no tiene límite. */
export function excesoDe(s: SobreAjustable): number {
  return s.presupuesto > 0 ? centavos(Math.max(0, s.gastado - s.presupuesto)) : 0;
}

/**
 * De qué sobres se puede mover: misma moneda, con espacio libre este mes, del que más tiene al
 * que menos. El propio sobre no.
 */
export function donantesPara(
  objetivo: SobreAjustable,
  otros: SobreAjustable[],
): (SobreAjustable & { libre: number })[] {
  return otros
    .filter((s) => s.id !== objetivo.id && s.moneda === objetivo.moneda && libreDe(s) > 0)
    .map((s) => ({ ...s, libre: centavos(libreDe(s)) }))
    .sort((a, b) => b.libre - a.libre || a.nombre.localeCompare(b.nombre, "es"));
}

/** Lo que se ofrece mover de entrada: lo que falta para cubrir el exceso, sin vaciar al otro. */
export function montoSugerido(objetivo: SobreAjustable, donante: { libre: number }): number | null {
  const exceso = excesoDe(objetivo);
  return exceso > 0 ? Math.min(exceso, donante.libre) : null;
}

/** El monto escrito en la hoja, con la regla del repositorio. `null` si no es un número ≥ 0. */
export function montoDeLaHoja(texto: string): number | null {
  const n = parseMonto(texto);
  return n !== undefined && n >= 0 ? centavos(n) : null;
}

export type CargaDeLimite = {
  categoryId: string;
  name: string;
  amount: number;
  currency: string;
  periodMonth: number;
  periodYear: number;
  confirmedOutsideWindow?: boolean;
};

const carga = (
  s: SobreAjustable,
  monto: number,
  periodo: AjusteDelSobre["periodo"],
  confirmado: boolean,
): CargaDeLimite => ({
  categoryId: s.id,
  name: s.nombre,
  amount: centavos(monto),
  currency: s.moneda,
  periodMonth: periodo.mes,
  periodYear: periodo.anio,
  ...(confirmado ? { confirmedOutsideWindow: true } : {}),
});

/** El límite nuevo del sobre, listo para `setEnvelopeBudgetAction`. */
export function cargaDelLimite(
  a: AjusteDelSobre,
  texto: string,
  confirmado: boolean,
): { ok: true; carga: CargaDeLimite } | { ok: false; error: string } {
  const monto = montoDeLaHoja(texto);
  if (monto === null) return { ok: false, error: "Escribí un monto válido." };
  if (monto === a.sobre.presupuesto) return { ok: false, error: "Es el mismo límite de ahora." };
  return { ok: true, carga: carga(a.sobre, monto, a.periodo, confirmado) };
}

export type Movida = {
  /** Primero baja el donante; si el segundo paso falla, se le devuelve lo que tenía. */
  pasos: [CargaDeLimite, CargaDeLimite];
  deshacer: CargaDeLimite;
  monto: number;
  asiQuedan: { objetivo: SobreAjustable; donante: SobreAjustable };
};

/** Mover `texto` del donante al sobre: los dos límites nuevos y cómo quedan. */
export function movidaEntreSobres(
  a: AjusteDelSobre,
  donanteId: string,
  texto: string,
  confirmado: boolean,
  fmt: (n: number) => string,
): { ok: true; movida: Movida } | { ok: false; error: string } {
  const donante = donantesPara(a.sobre, a.otros).find((d) => d.id === donanteId);
  if (!donante) return { ok: false, error: "Elegí de qué sobre mover." };
  const monto = montoDeLaHoja(texto);
  if (monto === null || monto <= 0) return { ok: false, error: "Escribí cuánto mover." };
  if (monto > donante.libre)
    return {
      ok: false,
      error: `En ${donante.nombre} quedan libres solo ${fmt(donante.libre)}.`,
    };
  const objetivo = { ...a.sobre, presupuesto: centavos(a.sobre.presupuesto + monto) };
  const desde = { ...donante, presupuesto: centavos(donante.presupuesto - monto) };
  return {
    ok: true,
    movida: {
      pasos: [
        carga(donante, desde.presupuesto, a.periodo, confirmado),
        carga(a.sobre, objetivo.presupuesto, a.periodo, confirmado),
      ],
      deshacer: carga(donante, donante.presupuesto, a.periodo, true),
      monto,
      asiQuedan: {
        objetivo,
        donante: {
          id: desde.id,
          nombre: desde.nombre,
          presupuesto: desde.presupuesto,
          gastado: desde.gastado,
          moneda: desde.moneda,
        },
      },
    },
  };
}
