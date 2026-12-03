import { KpiHero } from "@/components/kpi/kpi-hero";
import { HelpTip } from "@/components/shared/help-tip";
import { formatMoney } from "@/lib/format";
import {
  filasDeFuentes,
  leerEstabilidad,
  leerProximoMes,
  segmentosDeOrigen,
  titularDeIngresos,
} from "@/modules/financial-base/engine/ingresos-lectura";
import {
  getInteligenciaDeIngreso,
  type IngresosDelMes,
} from "@/modules/financial-base/services/ingresos-inteligencia-service";

const CLASE_TONO = { pos: "up", info: "flat", aviso: "warn", neutro: "flat" } as const;
/** Los colores de lo recibido, por puesto. «Otras» y «por recibir» van en neutro. */
const COLOR_DE_PUESTO = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"];

/**
 * La versión que se trae sus datos, para montarla en un `<Suspense>`. Best-effort: si la lectura
 * falla no pinta nada —la tabla de ingresos de abajo sigue funcionando—.
 */
export async function IngresosLeidosDelMes() {
  const ingresos = await getInteligenciaDeIngreso().catch(() => null);
  return ingresos ? <IngresosLeidos ingresos={ingresos} /> : null;
}

/**
 * Ingresos, leídos: la cabecera de Flujo · Ingresos del rediseño. Responde, en este orden, ¿cuánto
 * entró y qué falta?, ¿de dónde viene?, ¿qué tan parejo es? y ¿cómo viene el mes que sigue?
 *
 * Componente de servidor y sin librería de gráficos: la barra de origen y las barras de la
 * historia son CSS. Todo dato va escrito —monto, estado, porcentaje—; el color y el largo de una
 * barra acompañan, no informan solos.
 */
export function IngresosLeidos({ ingresos }: { ingresos: IngresosDelMes }) {
  const fmt = (n: number) => formatMoney(n, ingresos.moneda);
  const titular = titularDeIngresos(ingresos, fmt);
  const segmentos = segmentosDeOrigen(ingresos, fmt);
  const filas = filasDeFuentes(ingresos, fmt);
  const estabilidad = leerEstabilidad(
    ingresos,
    ingresos.serie,
    { mes: ingresos.mes, total: ingresos.real },
    fmt,
  );

  return (
    <div className="grid" data-ingresos-leidos>
      <section className="card card-pad ing-titular">
        <div className="ing-titular-cifra">
          <KpiHero etiqueta={titular.etiqueta} valor={titular.monto} moneda={ingresos.moneda} />
          <p className="ritmo-veredicto ing-veredicto">
            <span className={`delta ${CLASE_TONO[titular.tono]}`}>{titular.frase}</span>
          </p>
        </div>

        {segmentos.length > 0 ? (
          <div className="ing-origen">
            <div className="ing-sub-cab">
              <h3 className="ing-subtitulo">De dónde viene</h3>
            </div>
            <div
              className="ing-barra"
              role="img"
              aria-label={`De dónde viene: ${segmentos.map((s) => `${s.nombre} ${s.detalle}`).join("; ")}`}
            >
              {segmentos.map((s) => (
                <i
                  key={s.clave}
                  data-por-recibir={s.porRecibir ? "true" : undefined}
                  style={{
                    width: `${s.ancho}%`,
                    background: s.puesto === null ? undefined : COLOR_DE_PUESTO[s.puesto],
                  }}
                />
              ))}
            </div>
            <ul className="ing-leyenda">
              {segmentos.map((s) => (
                <li key={s.clave}>
                  <i
                    className="ing-muestra"
                    data-por-recibir={s.porRecibir ? "true" : undefined}
                    style={{
                      background: s.puesto === null ? undefined : COLOR_DE_PUESTO[s.puesto],
                    }}
                    aria-hidden="true"
                  />
                  <span className="ing-leyenda-nombre">{s.nombre}</span>
                  <span className="ing-leyenda-valor">{s.detalle}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className="cols-2">
        <div className="card card-pad" data-ingresos-fuentes>
          <div className="ing-sub-cab">
            <div>
              <h3 className="card-title">Tus fuentes este mes</h3>
              <div className="card-sub">Lo recibido contra lo agendado</div>
            </div>
          </div>
          {filas.length === 0 ? (
            <p className="ing-vacio">Todavía no hay fuentes de ingreso este mes.</p>
          ) : (
            <ul className="ing-fuentes">
              {filas.map((f) => (
                <li key={f.clave} className="ing-fuente">
                  <div className="ing-fuente-linea">
                    <span className="ing-fuente-nombre">{f.nombre}</span>
                    <span className="ing-fuente-monto" data-estado={f.estado}>
                      {f.monto}
                    </span>
                  </div>
                  <div className="ing-fuente-linea ing-fuente-sub">
                    <span>{f.detalle}</span>
                    <span className="ing-estado" data-estado={f.estado}>
                      {f.etiquetaEstado}
                      {f.extraordinario ? " · extraordinario" : ""}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card card-pad" data-ingresos-estabilidad>
          <div className="ing-sub-cab">
            <div>
              <h3 className="card-title">Qué tan parejo es</h3>
              <div className="card-sub">{estabilidad.frase}</div>
            </div>
            <span className={`delta ${CLASE_TONO[estabilidad.tono]}`}>{estabilidad.etiqueta}</span>
          </div>
          <div className="ing-historia" role="img" aria-label={estabilidad.descripcion}>
            {estabilidad.barras.map((b) => (
              <div key={b.mes} className="ing-mes" data-en-curso={b.enCurso ? "true" : undefined}>
                <div className="ing-mes-barra">
                  <i style={{ height: `${b.alto}%` }} />
                </div>
                <span className="ing-mes-etq">{b.etiqueta}</span>
              </div>
            ))}
          </div>
          <dl className="ing-datos">
            {ingresos.promedio6 !== null ? (
              <div>
                <dt>Promedio de 6 meses</dt>
                <dd>{fmt(ingresos.promedio6)}</dd>
              </div>
            ) : null}
            <div>
              <dt>
                El mes que viene, estimado{" "}
                <HelpTip
                  text="Es una estimación, no una promesa: lo que tenés agendado como recurrente más el promedio de tus ingresos variables de los últimos tres meses."
                  label="Cómo se estima"
                />
              </dt>
              <dd>{ingresos.proximoMes.estimado > 0 ? fmt(ingresos.proximoMes.estimado) : "—"}</dd>
            </div>
          </dl>
          <p className="ing-nota">{leerProximoMes(ingresos, fmt)}</p>
        </div>
      </section>
    </div>
  );
}
