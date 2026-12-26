/**
 * Cuánto lleva usado del mes con My Agent C+, dicho como lo dice el plan. El tope interno se mide
 * en tokens, que nunca se muestran («nunca tokens», ver `AGENT_LEVEL`): a la persona se le dice el
 * porcentaje, y el «?» explica cuántas consultas son. No se cuentan consultas: una larga gasta más.
 */
import { isPaidPlan, type Plan } from "@/lib/plan";
import { consultasAlMes } from "@/lib/planes/vitrina";

/** De 0 a 1. */
export function fraccionUsada(usado: number, tope: number): number {
  return tope > 0 ? Math.min(1, Math.max(0, usado / tope)) : 0;
}

/** «0 %», «Menos de 1 %», «37 %». Redondea hacia abajo: 100 % es solo cuando ya no queda. */
export function porcentajeUsado(usado: number, tope: number): string {
  const f = fraccionUsada(usado, tope);
  if (f > 0 && f < 0.01) return "Menos de 1 %";
  return `${Math.floor(f * 100)} %`;
}

/** Lo que explica el «?», o null si la cuenta no tiene plan. */
export function ayudaDelUso(plan: Plan): string | null {
  if (!isPaidPlan(plan)) return null;
  return `Tu plan incluye unas ${consultasAlMes(plan)} consultas al mes. Es aproximado: una pregunta corta gasta menos que un análisis largo.`;
}
