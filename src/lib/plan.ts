/**
 * Modelo de planes y gating de funciones (módulo puro). Fuente única de verdad
 * para qué incluye cada plan.
 *
 * Cuatro planes de pago a la venta con `NEXT_PUBLIC_TIERS_V2` —Essential, Essential+, Pro y
 * Max—, los tres anteriores —Esencial+, Pro+ y Max+— y `ninguno`, que NO es un plan
 * gratuito: es el estado de una cuenta viva sin suscripción activa. Ahí caen la
 * cuenta que nunca pagó, la que canceló y el miembro de un hogar que quedó
 * huérfano porque el titular bajó de plan. Una cuenta en `ninguno` conserva
 * TODOS sus datos y puede exportarlos; lo que no puede es seguir usando la app
 * hasta que se suscriba.
 *
 * La diferencia entre planes es el NIVEL DE ACOMPAÑAMIENTO, no una lista de
 * casillas: cuánto puede trabajar My Agent C+ y cuánto de tu historia recuerda.
 */
import { PLAN_TOKEN_LIMITS } from "@/lib/ai/limits";

/**
 * `esencial`, `pro` y `max` son los planes ANTERIORES: siguen existiendo y conservan su
 * comportamiento exacto para quien ya los tiene. `ess`, `essplus`, `progrupo` y `wealth` son
 * los planes nuevos (Essential, Essential+, Pro y Max). Solo letras minúsculas, sin guion
 * bajo: la guarda de `effective_plan` lee los nombres del SQL con `[a-z]+`.
 *
 * Ojo con los nombres: «Max» es `wealth` y «Max+» es `max`, el plan anterior.
 */
export type Plan =
  "ninguno" | "esencial" | "pro" | "max" | "ess" | "essplus" | "progrupo" | "wealth";

/**
 * Todos los planes de pago, anteriores y nuevos. De acá salen `PaidPlan` y el mapa de
 * precios de Stripe (un webhook tiene que reconocer cualquiera). Lo que se VENDE hoy no sale
 * de esta lista sino de `planesEnVenta`.
 */
export const PAID_PLANS = [
  "esencial",
  "pro",
  "max",
  "ess",
  "essplus",
  "progrupo",
  "wealth",
] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];

/** Los planes anteriores, en orden de escalera: lo que se vende con la bandera apagada. */
const PLANES_EN_VENTA_V1 = ["esencial", "pro", "max"] as const satisfies readonly PaidPlan[];
/** Los planes nuevos, en orden de escalera: los cuatro que se venden con `NEXT_PUBLIC_TIERS_V2`. */
const PLANES_EN_VENTA_V2 = [
  "ess",
  "essplus",
  "progrupo",
  "wealth",
] as const satisfies readonly PaidPlan[];

/**
 * Los planes que se pueden comprar, en orden de escalera. Pura: quien llama le pasa
 * `tiersV2Enabled()` (@/lib/flags).
 */
export function planesEnVenta(v2: boolean): readonly PaidPlan[] {
  return v2 ? PLANES_EN_VENTA_V2 : PLANES_EN_VENTA_V1;
}

/** Si `v` es un plan que hoy se puede comprar (para validar `?plan=` y acciones). */
export function esPlanEnVenta(v: unknown, v2: boolean): v is PaidPlan {
  return typeof v === "string" && (planesEnVenta(v2) as readonly string[]).includes(v);
}

/** Cada cuánto se cobra un plan. El plan (lo que da) no cambia con el período. */
export const PERIODOS = ["mensual", "anual"] as const;
export type Periodo = (typeof PERIODOS)[number];

export function esPeriodo(v: unknown): v is Periodo {
  return typeof v === "string" && (PERIODOS as readonly string[]).includes(v);
}

export function isPaidPlan(plan: Plan): plan is PaidPlan {
  return plan !== "ninguno";
}

/** Orden de la escalera: sirve para saber si un cambio es subida o bajada. */
export const PLAN_RANK: Record<Plan, number> = {
  ninguno: 0,
  ess: 1,
  essplus: 2,
  esencial: 3,
  pro: 4,
  max: 5,
  progrupo: 6,
  wealth: 7,
};

export function isUpgrade(from: Plan, to: Plan): boolean {
  return PLAN_RANK[to] > PLAN_RANK[from];
}

export function isDowngrade(from: Plan, to: Plan): boolean {
  return PLAN_RANK[to] < PLAN_RANK[from];
}

export type Feature =
  | "ai_chat"
  | "receipt_scanner"
  | "email_ingest"
  | "advanced_simulator"
  | "expert_review"
  | "investment_review"
  | "insurance_review"
  | "household"
  | "marketplace"
  | "crecimiento";

/**
 * Qué incluye cada plan.
 *
 * `ninguno` lo tiene todo apagado A PROPÓSITO: no es un tier gratuito
 * disimulado. El acceso a los datos propios (verlos, exportarlos, borrar la
 * cuenta) no pasa por esta tabla — nunca se le niega a nadie su propia
 * información.
 */
export const PLAN_FEATURES: Record<Plan, Record<Feature, boolean>> = {
  ninguno: {
    ai_chat: false,
    receipt_scanner: false,
    email_ingest: false,
    advanced_simulator: false,
    expert_review: false,
    investment_review: false,
    insurance_review: false,
    household: false,
    marketplace: false,
    crecimiento: false,
  },
  esencial: {
    ai_chat: true, // con el límite de uso del plan
    receipt_scanner: false, // la foto del recibo entra desde Pro+
    email_ingest: false, // la lectura del correo entra desde Pro+
    advanced_simulator: false,
    expert_review: false,
    investment_review: false,
    insurance_review: false,
    household: false,
    marketplace: false,
    crecimiento: true,
  },
  pro: {
    ai_chat: true,
    receipt_scanner: true,
    email_ingest: true,
    advanced_simulator: true,
    expert_review: false,
    investment_review: true,
    insurance_review: true,
    household: false,
    marketplace: false,
    crecimiento: true,
  },
  max: {
    ai_chat: true,
    receipt_scanner: true,
    email_ingest: true,
    advanced_simulator: true,
    expert_review: true,
    investment_review: true,
    insurance_review: true,
    household: true,
    marketplace: true,
    crecimiento: true,
  },
  ess: {
    ai_chat: true,
    receipt_scanner: true,
    email_ingest: true,
    advanced_simulator: false,
    expert_review: false,
    investment_review: false,
    insurance_review: false,
    household: true,
    marketplace: false,
    crecimiento: false,
  },
  essplus: {
    ai_chat: true,
    receipt_scanner: true,
    email_ingest: true,
    advanced_simulator: false,
    expert_review: false,
    investment_review: false,
    insurance_review: false,
    household: true,
    marketplace: false,
    crecimiento: false,
  },
  progrupo: {
    ai_chat: true,
    receipt_scanner: true,
    email_ingest: true,
    advanced_simulator: true,
    expert_review: false,
    investment_review: true,
    insurance_review: true,
    household: true,
    marketplace: false,
    crecimiento: true,
  },
  wealth: {
    ai_chat: true,
    receipt_scanner: true,
    email_ingest: true,
    advanced_simulator: true,
    expert_review: true,
    investment_review: true,
    insurance_review: true,
    household: true,
    marketplace: true,
    crecimiento: true,
  },
};

export const PLAN_LABEL: Record<Plan, string> = {
  ninguno: "Sin plan",
  esencial: "Esencial+",
  pro: "Pro+",
  max: "Max+",
  ess: "Essential",
  essplus: "Essential+",
  progrupo: "Pro",
  wealth: "Max",
};

/** Precio de referencia en dólares, para mostrar. El cobro real lo manda Stripe. */
export const PLAN_PRICE_USD: Record<PaidPlan, Record<Periodo, number>> = {
  // Los mismos montos que App Store y Google Play (y que Stripe): un cliente que compare
  // la web con la tienda tiene que ver el mismo precio.
  esencial: { mensual: 16.99, anual: 159.99 },
  pro: { mensual: 33.99, anual: 319.99 },
  max: { mensual: 46.99, anual: 449.99 },
  // Planes nuevos: la lista final de David (26-dic-2026). Stripe y las tiendas tienen que
  // cobrar estos mismos montos antes de encender la bandera.
  ess: { mensual: 14.99, anual: 149.99 },
  essplus: { mensual: 24.99, anual: 249.99 },
  progrupo: { mensual: 99.99, anual: 799.99 },
  wealth: { mensual: 169.99, anual: 999.99 },
};

/** Los planes que tienen precio con código de referido: solo los nuevos. */
export type PlanConReferido = "ess" | "essplus" | "progrupo" | "wealth";

/**
 * Precio con código de referido. Se vende SOLO en la web (las tiendas no lo tienen). Para
 * mostrar un precio, las pantallas usan `precioPara`, nunca esta tabla directo.
 */
export const PLAN_PRICE_REFERIDO: Record<PlanConReferido, Record<Periodo, number>> = {
  ess: { mensual: 13.49, anual: 134.99 },
  essplus: { mensual: 22.49, anual: 224.99 },
  progrupo: { mensual: 89.99, anual: 719.99 },
  wealth: { mensual: 152.99, anual: 899.99 },
};

function tieneReferido(plan: PaidPlan): plan is PlanConReferido {
  return Object.hasOwn(PLAN_PRICE_REFERIDO, plan);
}

/**
 * El precio a mostrar de un plan en un período. Con código de referido y un plan que lo tenga,
 * el de `PLAN_PRICE_REFERIDO`; si no, el de lista (`PLAN_PRICE_USD`). Pura.
 */
export function precioPara(plan: PaidPlan, periodo: Periodo, conCodigo: boolean): number {
  if (conCodigo && tieneReferido(plan)) return PLAN_PRICE_REFERIDO[plan][periodo];
  return PLAN_PRICE_USD[plan][periodo];
}

/** Días de prueba antes del primer cobro. La tarjeta se registra al abrir la cuenta. */
export const TRIAL_DAYS = 14;

export function can(plan: Plan, feature: Feature): boolean {
  return PLAN_FEATURES[plan][feature];
}

/**
 * Personas en el hogar por plan (TOTAL, incluido el titular). Es una tabla para
 * que sumar o mover un tier sea una línea. El "usado" cuenta miembros ACTIVOS +
 * invitaciones PENDIENTES (si no, se invita de más y al aceptar se pasa).
 *
 * Solo Max+ es un plan de hogar. Esa es justamente la razón por la que existe la
 * regla de orfandad: al bajar de Max+ a cualquier otro plan, el hogar ya no cabe.
 */
export const HOUSEHOLD_MEMBER_LIMITS: Record<Plan, number> = {
  ninguno: 1,
  esencial: 1,
  pro: 1,
  max: 3,
  ess: 2,
  essplus: 6,
  progrupo: 6,
  wealth: 6,
};

/**
 * Cuentas por suscripción (TOTAL, incluido el titular). En los planes nuevos es lo mismo que
 * `HOUSEHOLD_MEMBER_LIMITS`; en los anteriores también coincide hoy.
 */
export const PLAN_SEATS: Record<Plan, number> = {
  ninguno: 1,
  esencial: 1,
  pro: 1,
  max: 3,
  ess: 2,
  essplus: 6,
  progrupo: 6,
  wealth: 6,
};

/**
 * ── POR QUÉ ESTAS DOS FUNCIONES ACEPTAN `string` ────────────────────────────
 * El plan viene de `profiles.plan`: una columna de texto. El `as Plan` que hace
 * account-service es una PROMESA que nadie verifica en runtime, y el día que se
 * rompió costó caro: la migración a tres tiers entró a producción antes que el
 * código que entendía los valores nuevos, así que la base decía "max" mientras
 * el mapa desplegado todavía tenía `free` y `premium`. El índice devolvió
 * `undefined`, `undefined.toLocaleString()` explotó, y /configuracion se cayó 17
 * veces (Sentry CARTERAPLUS-6).
 *
 * El tipo no puede impedirlo porque la base de datos no está bajo el sistema de
 * tipos. Lo que sí se puede es decidir cómo se degrada: un plan desconocido cae
 * al mínimo —cupo 0, un solo miembro— que bloquea de más pero no tumba la
 * página. Una pantalla de ajustes que no abre es peor que un chat cerrado.
 */
export function householdMemberLimit(plan: Plan | (string & {})): number {
  return HOUSEHOLD_MEMBER_LIMITS[plan as Plan] ?? HOUSEHOLD_MEMBER_LIMITS.ninguno;
}

export function aiTokenLimit(plan: Plan | (string & {})): number {
  return PLAN_TOKEN_LIMITS[plan as Plan] ?? PLAN_TOKEN_LIMITS.ninguno;
}

/**
 * El nivel de My Agent C+ que se muestra en cada plan. Tres tramos, igual que el
 * medidor de la landing: es lo que hace entender en tres segundos por qué el
 * precio sube.
 *
 * NO decir «ilimitado» (hay tope: `PLAN_TOKEN_LIMITS`) ni «tokens» (lenguaje técnico
 * interno). Las cifras son las mismas del FAQ («¿Cuántas veces puedo preguntarle al
 * mes?»): unas 100 / 250 / 500, aproximadas a propósito porque una pregunta corta
 * consume menos que un análisis de todo el patrimonio. Guardan la proporción de los
 * topes (2 M / 5 M / 10 M tokens). Si cambia una, cambian las dos.
 */
export const AGENT_LEVEL: Record<PaidPlan, { nivel: string; detalle: string; tramos: number }> = {
  esencial: { nivel: "Esencial", detalle: "Unas 100 consultas al mes · Memoria básica", tramos: 1 },
  pro: { nivel: "Avanzado", detalle: "Unas 250 consultas al mes · Memoria ampliada", tramos: 2 },
  max: { nivel: "Completo", detalle: "Unas 500 consultas al mes · Memoria completa", tramos: 3 },
  ess: { nivel: "Esencial", detalle: "Unas 90 consultas al mes · Memoria básica", tramos: 1 },
  essplus: { nivel: "Esencial", detalle: "Unas 120 consultas al mes · Memoria básica", tramos: 1 },
  progrupo: {
    nivel: "Avanzado",
    detalle: "Unas 300 consultas al mes · Memoria ampliada",
    tramos: 2,
  },
  wealth: { nivel: "Completo", detalle: "Unas 600 consultas al mes · Memoria completa", tramos: 3 },
};

/** La promesa de cada plan, para la página de suscripción. */
export const PLAN_PROMISE: Record<PaidPlan, string> = {
  esencial: "Para tomar el control.",
  pro: "Tu asesor financiero para el día a día.",
  max: "Toda tu historia. Toda la capacidad.",
  ess: "Para tomar el control, solo o en pareja.",
  essplus: "Para que todo el hogar tome el control.",
  progrupo: "Para hacer crecer lo que construiste.",
  wealth: "Para usar My Agent C+ al máximo.",
};

/** Lo que suma cada plan respecto al anterior. Se lee de arriba hacia abajo. */
export const PLAN_BENEFITS: Record<PaidPlan, string[]> = {
  esencial: [
    "My Agent C+ esencial, con memoria básica",
    "Registro por chat y manual",
    "Presupuesto, sobres y salida de deudas",
    "Tu Índice Patrimonial y tu Número de Libertad",
  ],
  pro: [
    "My Agent C+ avanzado, con memoria ampliada",
    "Foto del recibo y lectura automática del correo",
    "Simulador avanzado de escenarios",
    "Revisión de inversiones y seguros",
  ],
  max: [
    "My Agent C+ completo, con memoria de todo tu camino",
    "Hogar compartido de hasta 3 personas",
    "Acompañamiento patrimonial personalizado",
    "Acceso anticipado al marketplace curado",
  ],
  ess: [
    "Hasta 2 cuentas en el mismo hogar",
    "Hasta 150 escaneos de recibos al mes para todo el hogar",
    "Registro por chat, a mano o con los avisos de tu banco por correo",
    "Presupuesto, sobres, metas y salida de deudas",
  ],
  essplus: [
    "Todo lo de Essential",
    "Hasta 6 cuentas en el mismo hogar",
    "Hasta 250 escaneos de recibos al mes para todo el hogar",
  ],
  progrupo: [
    "Todo lo de Essential+",
    "Crecimiento: tus inversiones, tu protección y tu patrimonio",
    "Hasta 6 cuentas en el mismo hogar",
    "Hasta 400 escaneos de recibos al mes para todo el hogar",
    "Simulador avanzado y revisión de inversiones y seguros",
  ],
  // Provisional, y solo lo que el código cumple. `expert_review` y `marketplace` están encendidas
  // en `PLAN_FEATURES`, pero nada las usa: no se prometen hasta que existan.
  wealth: [
    "Todo lo de Pro, con Crecimiento incluido",
    "Cada persona tiene el doble de consultas que en Pro",
    "Hasta 6 cuentas en el mismo hogar",
    "Hasta 1000 escaneos de recibos al mes para todo el hogar",
  ],
};
