import { HelpTip } from "@/components/shared/help-tip";
import { formatDayMonthTinyYear } from "@/lib/format";
import { PLAN_LABEL } from "@/lib/plan";
import type { ReferidoFila } from "@/lib/referrals/service";

/**
 * «Mis referidos»: una fila por persona que trajo el usuario, debajo de la tarjeta de invitación.
 *
 * Dos pieles y una máquina, como `ReferralCard`: `skin` cambia las clases, no lo que se dice.
 * De servidor: no hay nada que tocar salvo el «?», que es su propio componente de cliente.
 *
 * ── LO QUE NUNCA SALE ACÁ ───────────────────────────────────────────────────
 * Ni el correo completo ni un id: la RPC no los devuelve, y este componente no recibe nada que
 * no esté en `ReferidoFila`. Tampoco precios ni descuentos (Apple 3.1.1): el plan se dice por su
 * nombre y nada más.
 *
 * Con cero referidos no pinta nada: la tarjeta ya dice el contador.
 */
export function MisReferidos({
  items,
  skin = "web",
}: {
  items: readonly ReferidoFila[];
  skin?: "web" | "mobile";
}) {
  if (items.length === 0) return null;

  return (
    <section
      className={skin === "mobile" ? "ref-list ref-list-m" : "ref-list"}
      aria-labelledby="mis-referidos-titulo"
      data-mis-referidos
    >
      <div className="ref-list-head">
        <h3 id="mis-referidos-titulo">Mis referidos</h3>
        <HelpTip
          label="Qué significa «activa»"
          text="Activa: tiene un plan pago y su invitación sigue vigente. Inactiva: todavía no tiene un plan pago."
        />
      </div>
      <ul>
        {items.map((r, i) => (
          // Sin id a propósito (la lista no lo trae): la posición alcanza, la lista no se reordena.
          <li key={i} className="ref-item">
            <div className="ref-item-who">
              <b>{r.firstName ?? "Sin nombre"}</b>
              {r.emailMasked ? <span className="ref-item-mail">{r.emailMasked}</span> : null}
            </div>
            <div className="ref-item-meta">
              <span>Entró el {formatDayMonthTinyYear(r.referredOn)}</span>
              <span aria-hidden="true"> · </span>
              <span>{PLAN_LABEL[r.plan]}</span>
            </div>
            <span className={r.active ? "ref-item-st ref-item-on" : "ref-item-st"}>
              {r.active ? "Activa" : "Inactiva"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
