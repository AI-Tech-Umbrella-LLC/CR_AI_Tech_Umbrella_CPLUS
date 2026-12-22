import Link from "next/link";
import { HelpTip } from "@/components/shared/help-tip";
import { Icon } from "@/components/ui/icon";
import { PLAN_LABEL, precioPara } from "@/lib/plan";
import { BLOQUEO_CRECIMIENTO, type PanelCrecimiento } from "@/lib/planes/bloqueo-crecimiento";

/** El plan que abre Crecimiento. */
const DESTINO = "progrupo";

/**
 * Lo que ve en un panel de Crecimiento una cuenta cuyo plan no lo incluye. Los textos salen de
 * `bloqueo-crecimiento.ts`. Es solo la pantalla: quien decide si se muestra es el servidor
 * (`tieneCrecimiento()` al principio de cada página, antes de cargar datos).
 */
export function PanelBloqueado({ panel }: { panel: PanelCrecimiento }) {
  const { nombre, para, beneficios } = BLOQUEO_CRECIMIENTO[panel];

  return (
    <div className="prem-card" data-panel-bloqueado={panel}>
      <span className="plan-chip prem" style={{ marginBottom: 14 }}>
        <Icon name="lock" width={2.4} style={{ width: 12, height: 12 }} />
        {PLAN_LABEL[DESTINO].toUpperCase()}
      </span>
      <h3>
        {nombre}{" "}
        <HelpTip
          label="Qué pasa con tus datos"
          text="Lo que ya registraste sigue guardado. Al pasar a Pro lo volvés a ver acá."
        />
      </h3>
      <p className="ps">{para}</p>
      <ul className="prem-ben">
        {beneficios.map((b) => (
          <li key={b}>
            <Icon name="check" width={2.4} />
            <span>{b}</span>
          </li>
        ))}
      </ul>
      <Link className="btn btn-gold" href={`/suscripcion?plan=${DESTINO}`}>
        Pasar a {PLAN_LABEL[DESTINO]} · ${precioPara(DESTINO, "mensual", false)}/mes
      </Link>
    </div>
  );
}
