/**
 * El asesor y el plan: una cuenta sin Crecimiento (Essential y Essential+) no recibe del chat lo
 * que el plan no incluye — inversiones, seguros, patrimonio y libertad—. Ni los datos ni las
 * acciones. La regla vive en el SERVIDOR (la ruta del chat y el ejecutor de herramientas), no
 * solo en el texto del prompt: el modelo puede ignorar una instrucción, la ruta no.
 *
 * Puro, sin IO: quién tiene Crecimiento lo decide `tieneCrecimiento()` en la ruta y llega acá
 * como booleano. Con Crecimiento nada de esto cambia el comportamiento.
 */
import type { AIActionType } from "@/lib/ai/types";
import type { ContextScope } from "@/lib/ai/context-engine";

/** Lo que responde el asesor cuando le piden algo de Crecimiento. Una línea, sin vender de más. */
export const RESPUESTA_SIN_CRECIMIENTO =
  "Tus inversiones, tus seguros y tu patrimonio vienen con el plan Pro. Con tu plan te acompaño en tu presupuesto, tus gastos, tus metas, tus deudas y tus fondos de emergencia y de paz.";

/** Intenciones del router que solo responden con datos de Crecimiento. */
const INTENTS: ReadonlySet<string> = new Set([
  "resumen_inversiones",
  "informe_inversion",
  "dca_mensual",
  "plan_independencia",
  "numero_seguridad",
  "numero_independencia",
  "numero_libertad",
]);

/** Acciones que escriben en Crecimiento: aporte mensual a una inversión y alerta de precio. */
const ACCIONES: ReadonlySet<AIActionType> = new Set<AIActionType>([
  "create_price_alert",
  "set_dca",
]);

/** Dominios de `consultar_detalle` y métricas de `consultar_historial` que son de Crecimiento. */
const DOMINIOS = new Set(["inversiones", "dividendos"]);
const METRICAS = new Set(["patrimonio", "portafolio"]);

/** Herramientas que leen los números de libertad del usuario (patrimonio invertible). */
const HERRAMIENTAS = new Set(["proyectar_libertad_financiera", "anios_para_libertad"]);

/** ¿Esta intención del router pide datos de Crecimiento? */
export function intentDeCrecimiento(intent: string, params: Record<string, unknown> = {}): boolean {
  if (INTENTS.has(intent)) return true;
  if (intent === "consulta_detalle") return DOMINIOS.has(String(params.dominio));
  if (intent === "consulta_historial") return METRICAS.has(String(params.metrica));
  return false;
}

/** ¿Esta herramienta, con estos argumentos, devuelve datos de Crecimiento? */
export function herramientaDeCrecimiento(
  name: string,
  args: Record<string, unknown> = {},
): boolean {
  if (HERRAMIENTAS.has(name)) return true;
  if (name === "consultar_detalle") return DOMINIOS.has(String(args.dominio));
  if (name === "consultar_historial") return METRICAS.has(String(args.metrica));
  return false;
}

/** ¿Esta acción propuesta escribe en Crecimiento? */
export function accionDeCrecimiento(type: string): boolean {
  return ACCIONES.has(type as AIActionType);
}

/** El contexto sin los bloques de Crecimiento: ni portafolio ni patrimonio. */
export function scopeSinCrecimiento(scope: ContextScope): ContextScope {
  return { ...scope, portfolio: false, patrimonio: false };
}
