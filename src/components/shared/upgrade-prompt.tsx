import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { tiersV2Enabled } from "@/lib/flags";
import {
  esPlanEnVenta,
  PLAN_BENEFITS,
  PLAN_LABEL,
  PLAN_PRICE_USD,
  type PaidPlan,
  type Plan,
} from "@/lib/plan";
import { BLOQUEO_CRECIMIENTO } from "@/lib/planes/bloqueo-crecimiento";
import { OFERTA_AL_PAGAR } from "@/lib/planes/oferta-al-pagar";

/**
 * Upsell hacia el siguiente escalón. Aparece DESPUÉS de dar valor, nunca
 * bloqueando lo esencial.
 *
 * Muestra lo que suma el plan siguiente, no un catálogo: quien está en Esencial+
 * necesita saber qué gana con Pro+, no volver a leer lo que ya tiene. En Max+ no
 * se muestra nada — no hay a dónde subir y seguir empujando sería ruido.
 *
 * Desde Essential y Essential+ el escalón es Pro, y lo que se cuenta es Crecimiento.
 */
const SIGUIENTE: Record<Plan, Exclude<Plan, "ninguno"> | null> = {
  ninguno: "esencial",
  esencial: "pro",
  pro: "max",
  max: null,
  ess: "progrupo",
  essplus: "progrupo",
  progrupo: null,
  wealth: null,
};

/**
 * El destino de cada plan. Con los planes nuevos a la venta no se ofrece uno que ya no se vende:
 * sin plan se empieza por Essential, y los planes anteriores no ven oferta.
 */
function destinoDe(plan: Plan): PaidPlan | null {
  if (!tiersV2Enabled()) return SIGUIENTE[plan];
  if (plan === "ninguno") return "ess";
  const destino = SIGUIENTE[plan];
  return esPlanEnVenta(destino, true) ? destino : null;
}

/** Los tres paneles de Crecimiento de la web, en una línea cada uno (Libertad es solo de `/m`). */
const BENEFICIOS_CRECIMIENTO = (["inversiones", "defensa", "patrimonio"] as const).map((panel) => {
  const { nombre, para } = BLOQUEO_CRECIMIENTO[panel];
  return `${nombre}: ${para.charAt(0).toLowerCase()}${para.slice(1)}`;
});

export function UpgradePrompt({
  plan = "ninguno",
  compact = false,
}: {
  plan?: Plan;
  compact?: boolean;
}) {
  const destino = destinoDe(plan);
  if (!destino) return null;
  const haciaCrecimiento = destino === "progrupo";
  const beneficios = haciaCrecimiento ? BENEFICIOS_CRECIMIENTO : PLAN_BENEFITS[destino];

  return (
    <div className="prem-card">
      <span className="plan-chip prem" style={{ marginBottom: 14 }}>
        {PLAN_LABEL[destino].toUpperCase()}
      </span>
      <h3>Llevá tu acompañamiento más lejos</h3>
      <p className="ps">
        {haciaCrecimiento
          ? OFERTA_AL_PAGAR.progrupo.bajada
          : "Lo que cambia entre planes es la profundidad con la que My Agent C+ puede conocerte, recordar tu historia y acompañar tus decisiones."}
      </p>
      {!compact ? (
        <ul className="prem-ben">
          {beneficios.map((b) => (
            <li key={b}>
              <Icon name="check" width={2.4} />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <Link className="btn btn-gold" href="/suscripcion">
        Pasar a {PLAN_LABEL[destino]} · ${PLAN_PRICE_USD[destino].mensual}/mes
      </Link>
      <p className="ps" style={{ fontSize: 12, margin: "14px 0 0", opacity: 0.75 }}>
        Al subir, el cambio entra de una. Al bajar, seguís con tu plan hasta que venza el mes ya
        pagado.
      </p>
    </div>
  );
}
