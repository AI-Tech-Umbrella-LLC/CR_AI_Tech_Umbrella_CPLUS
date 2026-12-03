import Link from "next/link";

import { HelpTip } from "@/components/shared/help-tip";
import { formatMoney } from "@/lib/format";
import {
  leerAnomalias,
  leerComercios,
} from "@/modules/financial-base/engine/gasto-analitica-lectura";
import {
  getAnaliticaDeGasto,
  type AnaliticaDeGasto,
} from "@/modules/financial-base/services/gasto-analitica-service";

/**
 * La versión que se trae sus datos: un componente de servidor asíncrono, para montarlo dentro de
 * un `<Suspense>` y que llegue por streaming. Best-effort: si la lectura falla no pinta nada —un
 * fallo acá no puede tumbar el tab de Gastos—.
 */
export async function ComerciosYAnomaliasDelMes() {
  const analitica = await getAnaliticaDeGasto().catch(() => null);
  return analitica ? <ComerciosYAnomalias analitica={analitica} /> : null;
}

/**
 * «¿Qué comercios?» y «¿qué se salió de lo normal?» de Flujo · Gastos, lado a lado.
 *
 * Las dos son listas, no gráficos con ejes: una barra por comercio es un ranking que se lee de
 * arriba abajo, y cada fila lleva su monto ESCRITO —la barra compara, el número informa—. Es un
 * componente de servidor, sin librería: las barras son `width` en CSS.
 *
 * Las anomalías van en tono de aviso, no de alarma: «se salió de lo normal» no es «está mal», y
 * cada una lleva a su evidencia (los movimientos de esa categoría).
 */
export function ComerciosYAnomalias({ analitica }: { analitica: AnaliticaDeGasto }) {
  const fmt = (n: number) => formatMoney(n, analitica.moneda);
  const comercios = leerComercios(analitica.comercios, fmt);
  const anomalias = leerAnomalias(analitica.anomalias, fmt);

  return (
    <section className="cols-2" data-gasto-analitica>
      <div className="card card-pad" data-comercios>
        <div className="gan-cab">
          <div>
            <h3 className="card-title">A quién le pagaste este mes</h3>
            <div className="card-sub">Comercios, de mayor a menor</div>
          </div>
          <HelpTip
            text="Se agrupan los movimientos que tienen comercio anotado. Las sucursales de una misma cadena cuentan juntas."
            label="Cómo se agrupan los comercios"
          />
        </div>
        {comercios.filas.length === 0 ? (
          <p className="gan-vacio">Todavía no hay gastos con comercio anotado este mes.</p>
        ) : (
          <ol className="gan-lista">
            {comercios.filas.map((f) => (
              <li key={f.clave} className="gan-fila">
                <div className="gan-linea">
                  <span className="gan-nombre">{f.nombre}</span>
                  <span className="gan-monto">{f.monto}</span>
                </div>
                <div className="gan-barra" aria-hidden="true">
                  <i style={{ width: `${f.barra}%` }} />
                </div>
                <div className="gan-linea gan-sub">
                  <span>{f.detalle}</span>
                  <span>{f.parte} del gasto</span>
                </div>
              </li>
            ))}
          </ol>
        )}
        {comercios.resto || comercios.sinComercio ? (
          <div className="gan-pie">
            {comercios.resto ? <p>{comercios.resto}</p> : null}
            {comercios.sinComercio ? <p>{comercios.sinComercio}</p> : null}
          </div>
        ) : null}
      </div>

      <div className="card card-pad" data-anomalias>
        <div className="gan-cab">
          <div>
            <h3 className="card-title">Lo que se salió de lo normal</h3>
            <div className="card-sub">Contra tus últimos meses</div>
          </div>
          <HelpTip
            text="Un movimiento muy por encima de lo que solés gastar en esa categoría, o una categoría que va 30 % por encima de su promedio de tres meses."
            label="Qué cuenta como fuera de lo normal"
          />
        </div>
        {anomalias.filas.length === 0 ? (
          <p className="gan-vacio">Nada fuera de lo normal este mes.</p>
        ) : (
          <ul className="gan-lista">
            {anomalias.filas.map((f) => (
              <li key={f.clave}>
                <Link href={f.href} className="gan-anomalia">
                  <span className="gan-linea">
                    <span className="gan-nombre">{f.titulo}</span>
                    <span className="gan-monto">{f.monto}</span>
                  </span>
                  <span className="gan-sub">{f.detalle}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {anomalias.mas > 0 ? (
          <p className="gan-pie">
            Y {anomalias.mas} más.{" "}
            <Link href="/transacciones" className="gan-enlace">
              Ver movimientos
            </Link>
          </p>
        ) : null}
      </div>
    </section>
  );
}
