/**
 * La oferta que se muestra al pagar: un escalón arriba del plan elegido, solo en los planes
 * nuevos. Essential → Essential+ (más cuentas); Essential+ → Pro (Crecimiento). El resto no
 * tiene oferta.
 *
 * Puro y client-safe. Voz: voseo, en web y en móvil (CLAUDE.md: nunca sumar «tú»).
 */
import type { Plan } from "@/lib/plan";

export type PlanOfertado = "essplus" | "progrupo";

export type OfertaAlPagar = {
  titulo: string;
  bajada: string;
  beneficios: readonly string[];
};

/** El plan que se le ofrece a quien está por pagar `plan`, o `null` si no hay oferta. */
export function ofertaPara(plan: Plan): PlanOfertado | null {
  if (plan === "ess") return "essplus";
  if (plan === "essplus") return "progrupo";
  return null;
}

export const OFERTA_AL_PAGAR: Record<PlanOfertado, OfertaAlPagar> = {
  essplus: {
    titulo: "¿Son más de dos? Llevá hasta 6 cuentas",
    bajada:
      "Con Essential+, hasta 6 personas llevan sus finanzas en el mismo hogar, cada una con su cuenta.",
    beneficios: [
      "Hasta 6 cuentas en una sola suscripción",
      "Un presupuesto y unos sobres que comparte todo el hogar",
      "Más consultas con My Agent C+ y más escaneos de recibos",
    ],
  },
  progrupo: {
    titulo: "Se nota que cuidás cada dólar. Ponelo a crecer",
    bajada:
      "Pro suma Crecimiento: tus inversiones, tu protección y tu patrimonio, con My Agent C+ avanzado.",
    beneficios: [
      "Portafolio de inversiones con precios del mercado",
      "Defensa Patrimonial: tus seguros y coberturas, revisados",
      "My Agent C+ avanzado, con memoria ampliada",
    ],
  },
};
