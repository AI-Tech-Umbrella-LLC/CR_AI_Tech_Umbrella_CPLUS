/**
 * Todos los indicadores en v2 (ola 1 del doc 24, aprobada por Memo el 31-dic, artboard
 * `C-Indicadores-Todos`): los de Costa Rica y los de Estados Unidos, cada uno con su valor, su
 * cambio en seis meses y su historia. Antes solo se veían en la pantalla de siempre.
 *
 * Pura: recibe la vista del catálogo y devuelve lo que se dibuja.
 */
import { formatDayMonthTiny, formatDecimal, formatNumber } from "@/lib/format";
import type {
  IndicatorCard,
  IndicatorsViewModel,
} from "@/modules/wealth/services/indicators-service";

export type IndicadorV2 = {
  codigo: string;
  etiqueta: string;
  valor: string;
  /** «+0,25 pp en 6 meses», con su tono: subir una tasa o la inflación es malo para la persona. */
  cambio: { texto: string; tono: "mk-tp" | "mk-tn" | "mk-tm" } | null;
  /** «BCCR · al 12 dic». */
  fuente: string;
  /** Trazo de la mini-gráfica (64×24) y de la grande (318×80); vacío con menos de dos puntos. */
  mini: string;
  grande: string;
  /** Fecha del primer punto de la historia, «12 dic». */
  desde: string | null;
};

export type GrupoDeIndicadoresV2 = { grupo: string; indicadores: IndicadorV2[] };

/** Qué significa que suba, para la persona. Lo que no está acá es neutro (el dólar). */
const SUBIR_ES_MALO = new Set([
  "IPC",
  "TBP",
  "TPM",
  "TRI",
  "FED_PRIME",
  "FED_FUNDS",
  "SOFR",
  "US_TREASURY_10Y",
  "US_CPI",
]);

function valor(c: IndicatorCard): string {
  if (c.value == null) return "—";
  if (c.unit === "percent") return `${formatDecimal(c.value, 2)} %`;
  if (c.unit === "currency")
    return `₡${formatNumber(c.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return formatNumber(c.value, { maximumFractionDigits: 0 });
}

function cambio(c: IndicatorCard): IndicadorV2["cambio"] {
  const pp = c.unit === "percent";
  const v = pp ? c.change6mAbs : c.change6mPct == null ? null : c.change6mPct * 100;
  if (v == null) return null;
  const signo = v > 0 ? "+" : v < 0 ? "−" : "";
  const texto = `${signo}${formatDecimal(Math.abs(v), pp ? 2 : 1)}${pp ? " pp" : " %"} en 6 meses`;
  const tono = v === 0 || !SUBIR_ES_MALO.has(c.code) ? "mk-tm" : v > 0 ? "mk-tn" : "mk-tp";
  return { texto, tono };
}

/** El trazo de una serie en una caja de `ancho`×`alto`, con 3 px de aire arriba y abajo. */
export function trazo(valores: number[], ancho: number, alto: number): string {
  if (valores.length < 2) return "";
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const rango = max - min || 1;
  const paso = (ancho - 4) / (valores.length - 1);
  return valores
    .map((v, i) => {
      const x = 2 + i * paso;
      const y = 3 + (1 - (v - min) / rango) * (alto - 6);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join("");
}

export function todosLosIndicadoresDe(vm: IndicatorsViewModel): GrupoDeIndicadoresV2[] {
  return vm.groups
    .map((g) => ({
      grupo: g.group,
      indicadores: g.cards.map((c): IndicadorV2 => {
        const serie = c.history.map((p) => p.value);
        const fecha = c.observedDate ? formatDayMonthTiny(c.observedDate) : "";
        return {
          codigo: c.code,
          etiqueta: c.label,
          valor: valor(c),
          cambio: cambio(c),
          fuente: `${c.source}${fecha ? ` · al ${fecha}` : ""}`,
          mini: trazo(serie.slice(-12), 64, 24),
          grande: trazo(serie, 318, 80),
          desde: c.history[0] ? formatDayMonthTiny(c.history[0].date) : null,
        };
      }),
    }))
    .filter((g) => g.indicadores.length > 0);
}
