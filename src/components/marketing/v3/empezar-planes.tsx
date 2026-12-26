import { AYUDA_DEL_COBRO, CobroEnDolares } from "@/components/shared/cobro-en-dolares";
import { HelpTip } from "@/components/shared/help-tip";
import { tiersV2Enabled } from "@/lib/flags";
import { ahorroDelPlan, resumenDelPlan } from "@/lib/planes/vitrina";
import {
  AGENT_LEVEL,
  PERIODOS,
  planesEnVenta,
  PLAN_LABEL,
  PLAN_PROMISE,
  precioPara,
  type PaidPlan,
  type Periodo,
} from "@/lib/plan";

const NOMBRE_PERIODO: Record<Periodo, string> = { mensual: "Mensual", anual: "Anual" };
const POR: Record<Periodo, string> = { mensual: "/mes", anual: "/año" };

/**
 * El período y el plan de /empezar, como radios estilizados. Lo comparten el alta y el modo
 * «reanudar». Sin JS: cada precio se pinta en los dos períodos y el CSS `:has()` muestra el
 * del período marcado (`emp-por-mensual` / `emp-por-anual`). Con los planes nuevos, cada
 * tarjeta suma lo que incluye y, en el anual, cuánto se ahorra.
 */
export function PeriodoYPlanes({
  plan,
  periodo,
  conCodigo = false,
}: {
  plan: PaidPlan;
  periodo: Periodo;
  /** Precios con código de referido (solo con la bandera; lo decide el servidor). */
  conCodigo?: boolean;
}) {
  const v2 = tiersV2Enabled();
  return (
    <>
      <div className="emp-periodo" role="radiogroup" aria-label="Período de pago">
        {PERIODOS.map((p) => (
          <label key={p} className="emp-periodo-op">
            <input type="radio" name="periodo" value={p} defaultChecked={p === periodo} />
            <span>{NOMBRE_PERIODO[p]}</span>
          </label>
        ))}
      </div>
      <div className="emp-planes" role="radiogroup" aria-label="Plan">
        {planesEnVenta(v2).map((p) => (
          <label key={p} className="emp-plan">
            <input type="radio" name="plan" value={p} defaultChecked={p === plan} />
            <span className="emp-plan-cuerpo">
              <span className="emp-plan-nombre">{PLAN_LABEL[p]}</span>
              <span className="emp-plan-precio">
                {PERIODOS.map((per) => (
                  <span key={per} className={`emp-por-${per}`}>
                    {conCodigo ? <s className="emp-lista">${precioPara(p, per, false)}</s> : null}$
                    {precioPara(p, per, conCodigo)}
                    <small>{POR[per]}</small>
                  </span>
                ))}
                {v2 ? <AhorroAnual plan={p} conCodigo={conCodigo} /> : null}
              </span>
              <span className="emp-plan-promesa">{PLAN_PROMISE[p]}</span>
              {v2 ? (
                <span className="emp-plan-incluye">
                  <span>{resumenDelPlan(p)}</span>
                  <span>{AGENT_LEVEL[p].detalle}</span>
                </span>
              ) : null}
            </span>
          </label>
        ))}
      </div>
      <CobroEnDolares
        className="fine emp-cobro-usd"
        ayuda={<HelpTip label={AYUDA_DEL_COBRO.titulo} text={AYUDA_DEL_COBRO.texto} />}
      />
      {conCodigo ? <p className="fine emp-con-codigo">Precios con tu código de referido.</p> : null}
    </>
  );
}

/** El ahorro de pagar el año. Solo se ve con el anual marcado (`emp-por-anual`). */
function AhorroAnual({ plan, conCodigo }: { plan: PaidPlan; conCodigo: boolean }) {
  const pct = ahorroDelPlan(plan, conCodigo);
  if (pct === null) return null;
  return (
    <span className="emp-por-anual">
      <span className="emp-ahorro">Ahorrás {pct} %</span>
    </span>
  );
}

/** El monto del primer cobro: el del plan y el período marcados, también por `:has()`. */
export function PrecioPrimerCobro({ conCodigo = false }: { conCodigo?: boolean }) {
  return (
    <>
      {planesEnVenta(tiersV2Enabled()).map((p) => (
        <strong key={p} className={`emp-precio-${p}`}>
          {PERIODOS.map((per) => (
            <span key={per} className={`emp-por-${per}`}>
              ${precioPara(p, per, conCodigo)}
              {per === "anual" ? " por el año" : null}
            </span>
          ))}
        </strong>
      ))}
    </>
  );
}
