/**
 * Las respuestas del FAQ que nombran planes, cupos o cuentas. Cambian con la bandera de los
 * planes nuevos y leen los nombres y los números de `plan.ts`.
 */
import { tiersV2Enabled } from "@/lib/flags";
import { can, PLAN_LABEL, PLAN_SEATS, planesEnVenta, type PaidPlan } from "@/lib/plan";
import { consultasAlMes } from "@/lib/planes/vitrina";

/** «¿Cómo registro un gasto?»: qué formas de registrar trae cada plan. */
export function RegistroPorPlan() {
  if (tiersV2Enabled()) {
    return (
      <p>Todas están en los tres planes. Lo que cambia es cuántos recibos podés escanear al mes.</p>
    );
  }
  return (
    <p>
      El registro manual y por chat están en los tres planes. La foto del recibo y la lectura
      automática del correo entran desde <strong>{PLAN_LABEL.pro}</strong>.
    </p>
  );
}

/** «¿Cuántas veces puedo preguntarle al mes?» */
export function ConsultasPorPlan() {
  const v2 = tiersV2Enabled();
  const [uno, dos, tres] = planesEnVenta(v2) as readonly [PaidPlan, PaidPlan, PaidPlan];
  // Los planes anteriores se nombran acá sin el «+»; en los nuevos el «+» distingue a dos.
  const nombre = (p: PaidPlan) => (v2 ? PLAN_LABEL[p] : PLAN_LABEL[p].replace("+", ""));
  return (
    <>
      <p>
        Alrededor de{" "}
        <strong>
          {consultasAlMes(uno)} consultas al mes en {nombre(uno)}
        </strong>
        , unas{" "}
        <strong>
          {consultasAlMes(dos)} en {nombre(dos)}
        </strong>{" "}
        y unas{" "}
        <strong>
          {consultasAlMes(tres)} en {nombre(tres)}
        </strong>
        . Son cifras aproximadas a propósito: una pregunta corta consume menos que una que obliga a
        revisar todo tu patrimonio, así que el número real se mueve según lo que preguntés.
      </p>
      <p>
        Para dimensionarlo: en {nombre(uno)} son unas tres consultas por día, todos los días del
        mes. No es un plan pensado para que estés midiendo cuánto te queda.
      </p>
    </>
  );
}

const agente = (
  <span className="cw">
    My Agent C<i>+</i>
  </span>
);

/** «¿Cuál es la diferencia real entre los planes?» */
export function DiferenciaEntrePlanes() {
  if (tiersV2Enabled()) {
    return (
      <>
        <p>
          Cuántas personas entran en tu hogar, cuánto podés usar a {agente} y si el plan trae
          Crecimiento, que son los paneles de inversiones, protección y patrimonio:
        </p>
        <ul>
          {planesEnVenta(true).map((p) => (
            <li key={p}>
              <strong>{PLAN_LABEL[p]}</strong> — hasta {PLAN_SEATS[p]} cuentas, unas{" "}
              {consultasAlMes(p)} consultas al mes,{" "}
              {can(p, "crecimiento") ? "con Crecimiento" : "sin Crecimiento"}.
            </li>
          ))}
        </ul>
      </>
    );
  }
  return (
    <>
      <p>
        La profundidad del acompañamiento. Las herramientas financieras están en los tres; lo que
        cambia es cuánto podés usar a {agente} y cuánta memoria tiene de tu historia:
      </p>
      <ul>
        <li>
          <strong>{PLAN_LABEL.esencial}</strong> — uso esencial, memoria básica. Para ordenarte.
        </li>
        <li>
          <strong>{PLAN_LABEL.pro}</strong> — mayor uso, memoria ampliada, inversiones y hogar. Para
          decidir con acompañamiento.
        </li>
        <li>
          <strong>{PLAN_LABEL.max}</strong> — máxima capacidad y memoria completa de tu historia
          financiera.
        </li>
      </ul>
    </>
  );
}

/** «¿Puedo cambiar de plan después?»: lo que pasa con la información y con el hogar. */
export function AlCambiarDePlan() {
  if (tiersV2Enabled()) {
    return (
      <p>
        Tu información nunca se pierde al cambiar de plan. Lo que cambia es qué podés hacer con
        ella: sin <strong>{PLAN_LABEL.progrupo}</strong>, por ejemplo, los paneles de Crecimiento
        quedan cerrados. Antes de bajar, fijate cuántas personas hay en tu hogar:{" "}
        <strong>{PLAN_LABEL.ess}</strong> incluye hasta {PLAN_SEATS.ess} cuentas.
      </p>
    );
  }
  return (
    <p>
      Tu información nunca se pierde al cambiar de plan. Lo que cambia es qué podés hacer con ella.
      La única excepción es el hogar compartido: es parte de <strong>{PLAN_LABEL.max}</strong>, así
      que al bajar a otro plan el hogar se deshace. Vos conservás tu cuenta y tus datos; las otras
      personas también conservan los suyos, pero pasan a tener su propia suscripción.
    </p>
  );
}

/**
 * «¿Puedo compartir mi plan?» Solo con los planes nuevos. Habla únicamente de sumar personas al
 * hogar: las cuentas separadas dentro de un mismo plan todavía no existen.
 */
export function PreguntaCompartirPlan() {
  if (!tiersV2Enabled()) return null;
  const [uno, dos, tres] = planesEnVenta(true) as readonly [PaidPlan, PaidPlan, PaidPlan];
  return (
    <details className="qa">
      <summary>¿Puedo compartir mi plan?</summary>
      <div className="lp-r">
        <p>
          Sí, sumando personas a tu hogar. En <strong>{PLAN_LABEL[uno]}</strong> entran hasta{" "}
          {PLAN_SEATS[uno]} personas, y en <strong>{PLAN_LABEL[dos]}</strong> y{" "}
          <strong>{PLAN_LABEL[tres]}</strong>, hasta {PLAN_SEATS[tres]}, contándote a vos.
        </p>
        <p>
          Las invitás por correo desde Configuración. Cada una entra con su propio usuario y ven
          juntas las finanzas del hogar.
        </p>
      </div>
    </details>
  );
}

/** Mientras no se abren cuentas nuevas, en lugar de las preguntas sobre planes y precios. */
export function PreguntasCerradas() {
  return (
    <>
      <details className="qa">
        <summary>¿Cuándo puedo abrir mi cuenta?</summary>
        <div className="lp-r">
          <p>
            Todavía no recibimos cuentas nuevas: estamos terminando los planes. Cuando abramos, acá
            vas a ver qué incluye cada uno y cuánto cuesta.
          </p>
        </div>
      </details>
      <details className="qa">
        <summary>Ya tengo cuenta, ¿cambia algo?</summary>
        <div className="lp-r">
          <p>No. Entrás igual que siempre y tu información sigue donde está.</p>
        </div>
      </details>
    </>
  );
}
