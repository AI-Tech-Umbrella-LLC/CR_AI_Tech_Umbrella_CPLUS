import { scanLimit } from "@/lib/ai/limits";
import {
  can,
  PERIODOS,
  PLAN_LABEL,
  PLAN_SEATS,
  precioPara,
  type PaidPlan,
  type Periodo,
} from "@/lib/plan";
import { responderOfertaAction } from "@/lib/planes/acciones";
import { OFERTA_AL_PAGAR, type PlanOfertado } from "@/lib/planes/oferta-al-pagar";
import { diferenciaDePrecio, montoUsd } from "@/lib/planes/oferta-web";
import { ahorroDelPlan, consultasAlMes, notaSinCrecimiento } from "@/lib/planes/vitrina";
import { CabeceraEmpezar, PasosEmpezar } from "./empezar-marco";

const NOMBRE_PERIODO: Record<Periodo, string> = { mensual: "Mensual", anual: "Anual" };
const POR: Record<Periodo, string> = { mensual: "/mes", anual: "/año" };

/** Los beneficios que hablan de lo que `Cupos` ya dice con números: acá serían un renglón repetido. */
const YA_EN_CUPOS = /cuentas|consultas|escaneos/i;

/**
 * /empezar/mejorar: el plan elegido y el de arriba, lado a lado. Dos botones del mismo tamaño;
 * el del plan elegido va primero, así que también es el que se envía con Enter.
 *
 * Con Pro se elige además cómo pagarlo. El interruptor arranca en el período que la persona ya
 * traía y no toca el plan elegido, que sigue con el suyo (`periodoElegido`). Sin JS, como
 * /empezar: cada monto se pinta en los dos períodos y el CSS `:has()` muestra el marcado.
 */
export function EmpezarMejorar({
  elegido,
  ofertado,
  periodo,
  conCodigo,
  fechaCobro,
  yaUsoPrueba,
}: {
  elegido: PaidPlan;
  ofertado: PlanOfertado;
  periodo: Periodo;
  /** Solo si el checkout de esta cuenta va a cobrar el precio con código de referido. */
  conCodigo: boolean;
  fechaCobro: string;
  yaUsoPrueba: boolean;
}) {
  const oferta = OFERTA_AL_PAGAR[ofertado];
  const eligePeriodo = ofertado === "progrupo";
  const periodos: readonly Periodo[] = eligePeriodo ? PERIODOS : [periodo];
  const ahorro = ahorroDelPlan(ofertado, conCodigo);
  /** Lo que depende del período: uno solo, o los dos y que el CSS muestre el marcado. */
  const segunPeriodo = (pintar: (p: Periodo) => React.ReactNode) =>
    periodos.map((p) => (
      <span key={p} className={eligePeriodo ? `emp-por-${p}` : undefined}>
        {pintar(p)}
      </span>
    ));

  return (
    <div className="lp emp">
      <CabeceraEmpezar />
      <main className="wrap emp-main">
        <PasosEmpezar />
        <h1>{oferta.titulo}</h1>
        <p className="lead">
          {yaUsoPrueba
            ? "La prueba gratis ya la usaste, así que el primer cobro es hoy. Podés cancelar cuando querás."
            : `Hoy no pagás nada y podés cancelar cuando querás. El primer cobro sería el ${fechaCobro}.`}
        </p>

        <form action={responderOfertaAction} className="emp-form">
          <input type="hidden" name="de" value={elegido} />
          <input type="hidden" name="periodoElegido" value={periodo} />
          <div className="emp-oferta">
            <section className="emp-op" aria-labelledby="emp-op-elegido">
              <p className="lp-rotulo">El plan que elegiste</p>
              <h2 id="emp-op-elegido">{PLAN_LABEL[elegido]}</h2>
              <p className="emp-op-precio">
                {montoUsd(precioPara(elegido, periodo, conCodigo))}
                <small>{POR[periodo]}</small>
              </p>
              <ul className="emp-op-lista">
                <Cupos plan={elegido} />
                <li>{notaSinCrecimiento(elegido)}</li>
              </ul>
              <button
                type="submit"
                name="resultado"
                value="rechazada"
                className="lp-btn lp-btn-ghost btn-lg emp-op-btn"
              >
                Seguir con {PLAN_LABEL[elegido]}
              </button>
            </section>

            <section className="emp-op emp-op-arriba" aria-labelledby="emp-op-ofertado">
              <p className="lp-rotulo">Un escalón arriba</p>
              <h2 id="emp-op-ofertado">{PLAN_LABEL[ofertado]}</h2>
              {eligePeriodo ? (
                <div className="emp-periodo" role="radiogroup" aria-label="Cómo pagar Pro">
                  {PERIODOS.map((p) => (
                    <label key={p} className="emp-periodo-op">
                      <input type="radio" name="periodo" value={p} defaultChecked={p === periodo} />
                      <span>
                        {NOMBRE_PERIODO[p]}
                        {p === "anual" && ahorro !== null
                          ? ` · ahorrás\u00a0${ahorro}\u00a0%`
                          : null}
                      </span>
                    </label>
                  ))}
                </div>
              ) : null}
              <p className="emp-op-precio">
                {segunPeriodo((p) => (
                  <>
                    {montoUsd(precioPara(ofertado, p, conCodigo))}
                    <small>{POR[p]}</small>
                  </>
                ))}
              </p>
              <p className="emp-op-dif">
                {segunPeriodo((p) => (
                  <>
                    {montoUsd(diferenciaDePrecio(elegido, ofertado, p, conCodigo))} más{" "}
                    {p === "anual" ? "al año" : "al mes"} que {PLAN_LABEL[elegido]}
                    {eligePeriodo && p === "anual" ? " anual" : null}
                  </>
                ))}
              </p>
              <ul className="emp-op-lista">
                <Cupos plan={ofertado} desde={elegido} />
                {can(ofertado, "crecimiento") ? (
                  <li>
                    <b>Crecimiento completo para las {PLAN_SEATS[ofertado]} cuentas</b>:
                    inversiones, defensa patrimonial y patrimonio
                  </li>
                ) : null}
                {oferta.beneficios
                  .filter((b) => !YA_EN_CUPOS.test(b))
                  .map((b) => (
                    <li key={b}>{b}</li>
                  ))}
              </ul>
              <button
                type="submit"
                name="resultado"
                value="aceptada"
                className="lp-btn btn-green btn-lg emp-op-btn"
              >
                <span>
                  Subir a {PLAN_LABEL[ofertado]} ·{" "}
                  {segunPeriodo((p) => (
                    <>
                      {montoUsd(precioPara(ofertado, p, conCodigo))}
                      {POR[p]}
                    </>
                  ))}
                </span>
              </button>
            </section>
          </div>
          <p className="fine emp-op-pie">
            Cualquiera de los dos te lleva a Stripe, donde registrás la tarjeta. Nosotros nunca la
            vemos.
          </p>
        </form>
      </main>
    </div>
  );
}

/** Personas, consultas y escaneos del plan. Con `desde`, cuántas personas suma sobre ese plan. */
function Cupos({ plan, desde }: { plan: PaidPlan; desde?: PaidPlan }) {
  const suma = desde ? PLAN_SEATS[plan] - PLAN_SEATS[desde] : 0;
  return (
    <>
      <li>
        <b>Hasta {PLAN_SEATS[plan]} personas</b> en tu hogar
        {suma > 0 ? `: ${suma} cuentas más` : null}
      </li>
      <li>
        <b>Unas {consultasAlMes(plan)} consultas</b> al mes por persona con My Agent C+
      </li>
      <li>
        <b>{scanLimit(plan)} escaneos</b> de recibos al mes para todo el hogar
      </li>
    </>
  );
}
