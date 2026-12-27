import type { ReactNode } from "react";
import { tiersV2Enabled } from "@/lib/flags";
import {
  AGENT_LEVEL,
  PLAN_BENEFITS,
  PLAN_LABEL,
  PLAN_PROMISE,
  planesEnVenta,
  precioPara,
  type PaidPlan,
} from "@/lib/plan";
import { notaSinCrecimiento, planDestacado } from "@/lib/planes/vitrina";

/**
 * Lo editorial de cada tarjeta: lo que no es un dato del plan. Nombre, precio, promesa y nivel
 * de My Agent C+ salen siempre de `plan.ts`.
 */
type Tarjeta = {
  insignia?: string;
  /** El upsell en voz baja, debajo del precio. */
  delta?: string;
  beneficios: ReactNode[];
  remate: string;
  boton: string;
};

const todoLoDe = (plan: PaidPlan) => <strong>Todo lo de {PLAN_LABEL[plan]}</strong>;

const difMaxPro = Math.round(
  precioPara("max", "mensual", false) - precioPara("pro", "mensual", false),
);

const TARJETAS: Record<PaidPlan, Tarjeta> = {
  esencial: {
    beneficios: [
      "Ingresos, gastos y sobres por categoría",
      "Presupuesto y flujo mensual",
      "Deudas y estrategias de pago",
      "Fondo de emergencia y metas",
      "Patrimonio y su evolución en el tiempo",
      "Colones y dólares",
    ],
    remate: "Todo lo que necesitás para dejar de manejar tu dinero a ciegas.",
    boton: `Empezar con ${PLAN_LABEL.esencial}`,
  },
  pro: {
    insignia: "La experiencia completa",
    beneficios: [
      todoLoDe("esencial"),
      "Memoria ampliada de conversaciones, decisiones y objetivos",
      "Registro por chat, foto del recibo y las fuentes disponibles",
      "Inversiones y análisis de portafolio",
      "Comparación de escenarios y proyecciones",
      "Finanzas compartidas del hogar",
    ],
    remate: "Para quien no solo quiere ver sus números. Quiere saber qué hacer con ellos.",
    boton: `Probar ${PLAN_LABEL.pro} por 14 días`,
  },
  max: {
    delta: `Solo $${difMaxPro} más que ${PLAN_LABEL.pro}`,
    beneficios: [
      todoLoDe("pro"),
      "Memoria completa de tu historia financiera",
      "Análisis financiero de máxima profundidad",
      "Inversiones y patrimonio con análisis avanzado",
      "Escenarios y proyecciones más completos",
      "Contexto integral del hogar",
    ],
    remate: "Tu asesor no recuerda una conversación. Recuerda tu camino.",
    boton: `Quiero ${PLAN_LABEL.max}`,
  },
  ess: {
    beneficios: PLAN_BENEFITS.ess,
    remate: "Todo lo que necesitás para dejar de manejar tu dinero a ciegas.",
    boton: `Empezar con ${PLAN_LABEL.ess}`,
  },
  essplus: {
    insignia: "Recomendado",
    beneficios: PLAN_BENEFITS.essplus,
    remate: "La plata de la casa, clara para todos los que viven en ella.",
    boton: `Probar ${PLAN_LABEL.essplus} 14 días`,
  },
  progrupo: {
    beneficios: PLAN_BENEFITS.progrupo,
    remate: "Para quien no solo quiere ver sus números. Quiere hacerlos crecer.",
    boton: `Quiero ${PLAN_LABEL.progrupo}`,
  },
  wealth: {
    beneficios: PLAN_BENEFITS.wealth,
    remate: "Para quien consulta cada decisión y registra cada recibo.",
    boton: `Quiero ${PLAN_LABEL.wealth}`,
  },
};

/** El nombre del plan con el «+» en verde, si lo lleva. */
function Nombre({ plan }: { plan: PaidPlan }) {
  const nombre = PLAN_LABEL[plan];
  if (!nombre.endsWith("+")) return nombre;
  return (
    <>
      {nombre.slice(0, -1)}
      <i>+</i>
    </>
  );
}

/**
 * Las tarjetas de la sección «Planes»: las que se venden según la bandera, en orden de escalera,
 * con el plan recomendado destacado. La grilla se acomoda sola a tres o a cuatro (landing.css).
 */
export function PlanesLanding() {
  const v2 = tiersV2Enabled();
  const destacado = planDestacado(v2);
  return (
    <div className="planes">
      {planesEnVenta(v2).map((plan) => {
        const t = TARJETAS[plan];
        const agente = AGENT_LEVEL[plan];
        const sinCrecimiento = notaSinCrecimiento(plan);
        const hot = plan === destacado;
        return (
          <div key={plan} className={hot ? "lp-plan hot reveal" : "lp-plan reveal"}>
            {t.insignia ? <span className="badge">{t.insignia}</span> : null}
            <p className="nom">
              <Nombre plan={plan} />
            </p>
            <p className="promesa">{PLAN_PROMISE[plan]}</p>
            <p className="precio">
              <span className="lp-n">${precioPara(plan, "mensual", false)}</span>
              <span className="lp-m">/ mes</span>
            </p>
            {t.delta ? <p className="delta13">{t.delta}</p> : null}
            <div className="lp-agente-nivel">
              <p className="et">
                <span className="cw">
                  My Agent C<i>+</i>
                </span>
              </p>
              <p className="lv">
                <b>{agente.nivel}</b>
                <span className="lp-medidor3">
                  {[1, 2, 3].map((n) => (
                    <i key={n} className={n <= agente.tramos ? "lp-on" : undefined}></i>
                  ))}
                </span>
              </p>
              <small>{agente.detalle}</small>
            </div>
            <ul>
              {t.beneficios.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
            {sinCrecimiento ? <p className="lp-sin-crecimiento">{sinCrecimiento}</p> : null}
            <p className="remata">{t.remate}</p>
            <a
              className={hot ? "lp-btn btn-green" : "lp-btn lp-btn-ghost"}
              href={`/empezar?plan=${plan}`}
              style={{ height: "48px" }}
            >
              {t.boton}
            </a>
          </div>
        );
      })}
    </div>
  );
}

/**
 * La sección «Planes» mientras no se abren cuentas nuevas (ver `altasAbiertas`): sin tarjetas ni
 * precios. A quien ya tiene cuenta se le dice que nada cambia.
 */
export function PlanesEnCamino() {
  return (
    <section className="soft" id="planes">
      <div className="wrap">
        <div className="sec-head center reveal">
          <p className="lp-rotulo">Planes</p>
          <h2>
            Los planes nuevos,
            <br />
            <em>en camino.</em>
          </h2>
          <p className="lead">
            Los estamos terminando. Cuando abramos cuentas nuevas, acá vas a ver qué incluye cada
            uno y cuánto cuesta.
          </p>
          <p className="fine">
            ¿Ya tenés cuenta? Todo sigue igual:{" "}
            <a className="lp-enlace" href="/login">
              iniciá sesión
            </a>
            .
          </p>
        </div>
      </div>
    </section>
  );
}
