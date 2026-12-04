/**
 * Leer una póliza desde una foto (Patrimonio · Protección: «Agregar póliza · O escaneá el
 * documento»). El modelo de visión devuelve un JSON; acá se pide y se valida. Puro: la llamada
 * al proveedor vive en el orquestador (`scanPolicy`), igual que la del recibo.
 *
 * Lo que vuelve es un BORRADOR: llena el formulario de alta y la persona lo revisa antes de
 * guardar. Lo que el modelo no pueda leer con seguridad queda vacío; nunca se inventa.
 */

/** Los tipos que el formulario de alta ofrece (los de `policyInputSchema`, sin `empresarial`). */
export const TIPOS_DE_POLIZA = [
  "gastos_mayores",
  "vida",
  "gastos_menores",
  "incapacidad",
  "hogar",
  "vehiculo",
  "patrimonial",
  "familiar",
  "otro",
] as const;
export type TipoDePoliza = (typeof TIPOS_DE_POLIZA)[number];

const FRECUENCIAS = ["mensual", "trimestral", "semestral", "anual"] as const;
const MONEDAS = ["CRC", "USD", "EUR", "MXN", "COP", "GBP"] as const;

export type PolizaEscaneada = {
  policyType: TipoDePoliza | null;
  provider: string | null;
  coverage: number | null;
  premium: number | null;
  premiumFrequency: (typeof FRECUENCIAS)[number] | null;
  currency: (typeof MONEDAS)[number] | null;
  /** YYYY-MM-DD. */
  renewalDate: string | null;
};

export const POLIZA_VACIA: PolizaEscaneada = {
  policyType: null,
  provider: null,
  coverage: null,
  premium: null,
  premiumFrequency: null,
  currency: null,
  renewalDate: null,
};

export const POLICY_PROMPT =
  "Eres un extractor de pólizas de seguro (Costa Rica y Latinoamérica). Analiza la imagen del " +
  "documento (póliza, certificado, recibo de prima o carátula) y devuelve SOLO un JSON válido, sin " +
  "texto extra, con esta forma: " +
  '{"policyType": string|null, "provider": string|null, "coverage": number|null, ' +
  '"premium": number|null, "premiumFrequency": string|null, "currency": string|null, ' +
  '"renewalDate": "YYYY-MM-DD"|null}. ' +
  `policyType es uno de: ${TIPOS_DE_POLIZA.join(", ")} (salud con hospitalización = gastos_mayores; ` +
  "consultas y medicinas = gastos_menores; riesgos del trabajo o pérdida de ingresos = incapacidad; " +
  "auto o moto = vehiculo; casa, incendio o terremoto = hogar). provider es la aseguradora (ej. INS, " +
  "ASSA, Mapfre, Pan-American Life). coverage es la suma asegurada total. premium es la prima a " +
  "pagar por período y premiumFrequency su período: mensual, trimestral, semestral o anual. " +
  "currency es el código ISO (CRC si dice colones o ₡; USD si dice dólares o $). renewalDate es " +
  "la fecha de vencimiento o renovación de la vigencia. Si un dato no se lee con seguridad, null. " +
  "No inventes nada.";

const fechaValida = (v: unknown): string | null => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : v;
};
const montoValido = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
const deLista = <T extends string>(lista: readonly T[], v: unknown): T | null =>
  typeof v === "string" && (lista as readonly string[]).includes(v.trim().toLowerCase())
    ? (v.trim().toLowerCase() as T)
    : null;

/** El JSON del modelo → borrador validado. Cualquier campo dudoso queda en null. */
export function leerPoliza(texto: string): PolizaEscaneada {
  const m = texto.match(/\{[\s\S]*\}/);
  if (!m) return POLIZA_VACIA;
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(m[0]) as Record<string, unknown>;
  } catch {
    return POLIZA_VACIA;
  }
  const aseguradora = typeof o.provider === "string" ? o.provider.trim().slice(0, 80) : "";
  const moneda = typeof o.currency === "string" ? o.currency.trim().toUpperCase() : "";
  return {
    policyType: deLista(TIPOS_DE_POLIZA, o.policyType),
    provider: aseguradora || null,
    coverage: montoValido(o.coverage),
    premium: montoValido(o.premium),
    premiumFrequency: deLista(FRECUENCIAS, o.premiumFrequency),
    currency: (MONEDAS as readonly string[]).includes(moneda)
      ? (moneda as PolizaEscaneada["currency"])
      : null,
    renewalDate: fechaValida(o.renewalDate),
  };
}

/** ¿Se leyó algo que valga la pena? Si no, se le dice a la persona en vez de abrir un formulario vacío. */
export function seLeyoAlgo(p: PolizaEscaneada): boolean {
  return p.policyType !== null || p.provider !== null || p.coverage !== null || p.premium !== null;
}
