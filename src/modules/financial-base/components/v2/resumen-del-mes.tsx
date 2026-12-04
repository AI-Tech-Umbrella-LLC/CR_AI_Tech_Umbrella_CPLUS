import Link from "next/link";

import { KpiHero } from "@/components/kpi/kpi-hero";
import { formatMoney } from "@/lib/format";
import { leerResumenDelMes } from "@/modules/financial-base/engine/resumen-del-mes";
import {
  getResumenDelMes,
  type ResumenDelMesDatos,
} from "@/modules/financial-base/services/resumen-del-mes-service";

const CLASE_TONO = { pos: "up", neg: "down", neutro: "flat" } as const;

/** La versión que se trae sus datos, para montarla en un `<Suspense>`. Best-effort. */
export async function ResumenDelMesActual() {
  const datos = await getResumenDelMes().catch(() => null);
  return datos ? <ResumenDelMes datos={datos} /> : null;
}

/**
 * Flujo · Resumen del mes: el balance a hoy, cuánto va de lo esperado en ingresos y en gastos,
 * los últimos meses y lo que falta pagar. Es la puerta de Flujo: cada bloque lleva a la pantalla
 * que lo explica (Ingresos, Gastos).
 *
 * Componente de servidor, sin librería de gráficos: barras en CSS, y cada una con su número
 * escrito al lado. La marca de «hoy» sobre la barra de gastos es lo que permite leer el ritmo de
 * un vistazo: si lo gastado pasó la marca, se va más rápido que el mes.
 */
export function ResumenDelMes({ datos }: { datos: ResumenDelMesDatos }) {
  const fmt = (n: number) => formatMoney(n, datos.moneda);
  const r = leerResumenDelMes(datos, fmt);

  return (
    <div className="grid" data-resumen-del-mes>
      <section className="card card-pad rdm-titular">
        <div className="rdm-cifra">
          <KpiHero etiqueta="Balance del mes a hoy" valor={r.balance} moneda={datos.moneda} />
          <p className="ritmo-veredicto rdm-veredicto">
            <span className={`delta ${CLASE_TONO[r.tono]}`}>{r.frase}</span>
          </p>
        </div>

        <div className="rdm-avances">
          <div className="rdm-avance" data-avance="ingresos">
            <div className="rdm-linea">
              <Link href="/ingresos" className="rdm-nombre">
                Ingresos
              </Link>
              <span className="rdm-valor">
                <b>{fmt(r.ingresos.real)}</b>
                {r.ingresos.de > 0 ? ` de ${fmt(r.ingresos.de)}` : ""}
                {r.ingresos.porcentaje ? ` · ${r.ingresos.porcentaje}` : ""}
              </span>
            </div>
            <div className="rdm-barra" aria-hidden="true">
              <i style={{ width: `${r.ingresos.barra}%` }} />
            </div>
          </div>
          <div className="rdm-avance" data-avance="gastos">
            <div className="rdm-linea">
              <Link href="/gastos" className="rdm-nombre">
                Gastos
              </Link>
              <span className="rdm-valor">
                <b>{fmt(r.gastos.real)}</b>
                {r.gastos.de > 0 ? ` de ${fmt(r.gastos.de)}` : ""}
                {r.gastos.porcentaje ? ` · ${r.gastos.porcentaje}` : ""}
              </span>
            </div>
            <div
              className="rdm-barra"
              data-excedido={r.gastos.excedido ? "true" : undefined}
              aria-hidden="true"
            >
              <i style={{ width: `${r.gastos.barra}%` }} />
              {r.gastos.de > 0 ? <u style={{ left: `${r.gastos.marcaHoy}%` }} /> : null}
            </div>
            {r.gastos.de > 0 ? (
              <p className="rdm-nota">
                La marca es el día de hoy dentro del mes ({datos.hoy} de {datos.diasDelMes}).
                {r.gastos.excedido ? " Ya pasaste el presupuesto del mes." : ""}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <section className="cols-2">
        <div className="card card-pad" data-resumen-meses>
          <div className="rdm-cab">
            <h3 className="card-title">Últimos meses</h3>
            <span className="rdm-leyenda" aria-hidden="true">
              <span>
                <i data-serie="entra" />
                Entra
              </span>
              <span>
                <i data-serie="sale" />
                Sale
              </span>
            </span>
          </div>
          <div className="rdm-meses" role="img" aria-label={r.descripcionMeses}>
            {r.meses.map((m) => (
              <div key={m.mes} className="rdm-mes" data-en-curso={m.enCurso ? "true" : undefined}>
                <div className="rdm-par">
                  <i data-serie="entra" style={{ height: `${m.entra}%` }} />
                  <i data-serie="sale" style={{ height: `${m.sale}%` }} />
                </div>
                <span className="rdm-mes-etq">{m.etiqueta}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card card-pad" data-resumen-compromisos>
          <div className="rdm-cab">
            <h3 className="card-title">Compromisos que faltan</h3>
            {r.totalCompromisos.cuantos > 0 ? (
              <span className="rdm-total">{r.totalCompromisos.monto}</span>
            ) : null}
          </div>
          {r.compromisos.length === 0 ? (
            <p className="rdm-vacio">No queda nada comprometido por pagar este mes.</p>
          ) : (
            <ul className="rdm-compromisos">
              {r.compromisos.map((c) => (
                <li key={c.id}>
                  <span className="rdm-compromiso-nombre">{c.nombre}</span>
                  <span className="rdm-compromiso-monto">{c.monto}</span>
                </li>
              ))}
            </ul>
          )}
          {r.totalCompromisos.cuantos > r.compromisos.length ? (
            <p className="rdm-nota">
              Y {r.totalCompromisos.cuantos - r.compromisos.length} más.{" "}
              <Link href="/gastos" className="rdm-enlace">
                Ver en Gastos
              </Link>
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
