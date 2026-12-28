/**
 * Quien paga a la vez por la web (Stripe) y en la tienda: qué se le dice. Puro, sin IO; si las dos
 * se renuevan lo confirma `services/dos-suscripciones.ts`.
 *
 * Son dos cobros y dos cancelaciones: cancelar una no toca la otra. La frase nombra las dos y dice
 * dónde se cancela cada una. Solo va en la web: dentro de la app no se nombra otro lugar donde se
 * paga (Apple 3.1.1).
 */
import { NOMBRE_TIENDA, type Tienda } from "@/lib/billing/aviso-tienda-borrado";
import { PLAN_LABEL, type PaidPlan } from "@/lib/plan";

export type DosSuscripciones = {
  /** El plan que se paga por la web. */
  web: PaidPlan;
  /** El plan que cobra la tienda, y cuál tienda. */
  tienda: PaidPlan;
  plataforma: Tienda;
  /** Alguna está en prueba gratis: todavía no se cobró. */
  enPrueba: boolean;
};

const DONDE_SE_CANCELA: Record<Tienda, string> = {
  ios: "en las suscripciones de tu cuenta de Apple",
  android: "en las suscripciones de Google Play",
};

/** La frase, partida donde cada pantalla nombra su camino a cancelar la de la web. */
export function fraseDeDosSuscripciones(d: DosSuscripciones): { antes: string; despues: string } {
  const cobro = d.enPrueba ? "se van a cobrar" : "se cobran";
  const tienda = NOMBRE_TIENDA[d.plataforma];
  return {
    antes: `Tenés dos suscripciones activas y ${cobro} las dos: ${PLAN_LABEL[d.web]} por la web y ${PLAN_LABEL[d.tienda]} en ${tienda}. Cancelar una no cancela la otra: la de la web se cancela en `,
    despues: ` y la de ${tienda}, ${DONDE_SE_CANCELA[d.plataforma]}.`,
  };
}
