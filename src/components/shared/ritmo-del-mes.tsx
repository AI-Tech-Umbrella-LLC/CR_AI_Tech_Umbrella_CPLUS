import { PremiumLineChart } from "@/components/charts/lazy";
import {
  ChartFrame,
  LeyendaSeries,
  describirGrafico,
  tablaDeDatos,
  type SerieDef,
} from "@/components/charts/core";
import { formatMoney } from "@/lib/format";
import type { PuntoRitmoGrafico } from "@/modules/financial-base";

const SERIES_RITMO: SerieDef[] = [
  { clave: "Real", etiqueta: "Real", color: "var(--chart-1)", marca: "linea" },
  { clave: "Ideal", etiqueta: "Ideal", color: "var(--muted-2)", marca: "linea", guion: true },
];

/**
 * El ritmo del mes: el gasto acumulado real contra el ideal, día por día.
 *
 * Un solo componente para las dos pantallas que lo muestran (Hoy · Panel y Flujo · Gastos): es el
 * mismo número, y dos gráficos del mismo número terminan divergiendo en el primer ajuste.
 *
 * Vive en `components/shared` y NO se exporta desde el barrel de `financial-base`: es un componente
 * con gráficos, y un barrel que lo reexporta mete el núcleo de gráficos (~107 kB gzip) en el
 * arranque de toda ruta que importe cualquier otra cosa del barrel. Pasó una vez (ver
 * `tests/unit/barrel-sin-graficos.test.ts`).
 *
 * La línea real se corta en hoy —su extremo ES la marca de hoy— y la ideal sigue hasta el cierre,
 * donde vale el presupuesto del mes. Con menos de dos días no hay línea que trazar: el marco lo
 * dice en vez de dibujar un punto suelto.
 */
export function RitmoDelMes({
  serie,
  hoy,
  currency,
  titulo = "Ritmo del mes",
  alto = 200,
}: {
  serie: PuntoRitmoGrafico[];
  hoy: number;
  currency: string;
  titulo?: string;
  alto?: number;
}) {
  const fmt = (n: number) => formatMoney(n, currency);
  return (
    <ChartFrame
      titulo={titulo}
      subtitulo={`gasto acumulado · día ${hoy}`}
      alto={alto}
      estado={serie.length < 2 ? "vacio" : "datos"}
      mensajeVacio="Todavía no hay días suficientes para trazar el ritmo del mes."
      descripcion={describirGrafico({
        titulo: "Gasto acumulado real del mes frente al ritmo ideal",
        serie: serie
          .filter((p) => p.Real !== undefined)
          .map((p) => ({ x: p.x, y: p.Real ?? null })),
        formato: fmt,
      })}
      tabla={tablaDeDatos(serie, SERIES_RITMO, fmt, "Día")}
      leyenda={<LeyendaSeries series={SERIES_RITMO} />}
    >
      <PremiumLineChart
        data={serie}
        xKey="x"
        currency={currency}
        series={SERIES_RITMO.map((s) => ({
          key: s.clave,
          label: s.etiqueta,
          color: s.color,
          dashed: s.guion,
        }))}
      />
    </ChartFrame>
  );
}
