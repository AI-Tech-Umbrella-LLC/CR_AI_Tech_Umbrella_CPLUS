import { formatMoney } from "@/lib/format";
import type { LibreParaGastar } from "@/modules/financial-base/engine/free-to-spend";
import { lecturaDelRitmo, serieDelRitmo } from "@/modules/financial-base/engine/ritmo-lectura";
import { RitmoDelMes } from "@/modules/financial-base/components/v2/ritmo-del-mes";

const CLASE_TONO = { pos: "up", neg: "down", aviso: "warn", neutro: "flat" } as const;

/**
 * La trayectoria del mes en Flujo · Gastos: cómo se fue acumulando el gasto contra el ritmo ideal,
 * con el veredicto escrito debajo.
 *
 * Es el MISMO ritmo y la MISMA frase del titular de Hoy · Panel (`RitmoDelMes` + `lecturaDelRitmo`):
 * quien salta del panel a Gastos tiene que encontrar el número que acaba de leer, no otro parecido.
 * Acá además se dice contra qué se mide: lo gastado, el presupuesto del mes y lo comprometido que
 * falta pagar.
 */
export function TrayectoriaDelMes({
  libre,
  currency,
}: {
  libre: LibreParaGastar;
  currency: string;
}) {
  const fmt = (n: number) => formatMoney(n, currency);
  const { frase, tono } = lecturaDelRitmo(libre, fmt);
  // El ideal cierra el mes en el presupuesto completo: esa es la línea de presupuesto.
  const presupuesto = libre.ritmo[libre.ritmo.length - 1]?.ideal ?? 0;

  return (
    <section className="card card-pad" data-trayectoria-mes>
      <RitmoDelMes
        serie={serieDelRitmo(libre)}
        hoy={libre.hoy}
        currency={currency}
        titulo="Trayectoria del mes"
        alto={220}
      />
      <div className="ritmo-pie">
        <p className="ritmo-veredicto">
          <span className={`delta ${CLASE_TONO[tono]}`}>{frase}</span>
        </p>
        <p className="ritmo-detalle">
          Gastado {fmt(libre.gastoAHoy)} de {fmt(presupuesto)} presupuestados
          {libre.compromisosPendientes > 0
            ? ` · ${fmt(libre.compromisosPendientes)} comprometidos por pagar`
            : ""}
        </p>
      </div>
    </section>
  );
}
