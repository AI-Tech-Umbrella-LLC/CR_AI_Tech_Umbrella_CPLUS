import "server-only";

/**
 * Extracción de datos de un recibo (OCR asistido por IA). Reutiliza el proveedor
 * de visión (Gemini). Descuenta del cupo de escaneos del hogar. El resultado se
 * REVISA y confirma antes de guardar (nunca se persiste automáticamente).
 */
import { requireUser } from "@/lib/auth/session";
import { DE_LA_SESION } from "@/lib/ai/permiso/candado";
import { createGeminiProvider } from "@/lib/ai/providers/gemini";
import { escanearConCupo } from "@/lib/ai/escanear-con-cupo";
import { extraccionVacia } from "@/lib/ai/scan-errors";
import { fechaDeRecibo, hoyParaRecibo, INSTRUCCION_FECHA_RECIBO } from "@/lib/ai/receipt-date";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";

export type ReceiptExtraction = {
  amount: number | null;
  date: string | null; // YYYY-MM-DD
  merchant: string | null;
  currency: string | null;
  confidence: number; // 0-1 (interno, no se muestra al usuario)
  configured: boolean;
  /** Cuántos escaneos le quedan al hogar, solo cuando ya son pocos. */
  aviso?: string | null;
};

const PROMPT = `Eres un extractor de recibos. Analiza la imagen y devuelve SOLO un objeto JSON válido (sin texto adicional, sin markdown) con esta forma:
{"amount": number|null, "date": "YYYY-MM-DD"|null, "dateText": string|null, "merchant": string|null, "currency": "CRC"|"USD"|"EUR"|"MXN"|"COP"|"GBP"|null, "confidence": number}
- amount: el TOTAL pagado (solo el número, sin símbolos).
- date y dateText: ${INSTRUCCION_FECHA_RECIBO}
- merchant: el nombre del comercio.
- currency: la moneda detectada (₡=CRC, $=USD).
- confidence: 0 a 1 según tu certeza.
Si un dato no aparece, usa null.`;

function parseJson(text: string): Record<string, unknown> | null {
  const cleaned = text
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

const SUPPORTED = ["CRC", "USD", "EUR", "MXN", "COP", "GBP"];

function leerExtraccion(text: string): ReceiptExtraction {
  const data = parseJson(text) ?? {};

  const amount = typeof data.amount === "number" && data.amount > 0 ? data.amount : null;
  const fecha = fechaDeRecibo(data, hoyParaRecibo());
  const dateRaw = fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : null;
  const merchant =
    typeof data.merchant === "string" && data.merchant.trim()
      ? data.merchant.trim().slice(0, 120)
      : null;
  const curRaw = typeof data.currency === "string" ? data.currency.toUpperCase() : null;
  const currency = curRaw && SUPPORTED.includes(curRaw) ? curRaw : null;
  const confidence =
    typeof data.confidence === "number" ? Math.max(0, Math.min(1, data.confidence)) : 0.5;

  return { amount, date: dateRaw, merchant, currency, confidence, configured: true };
}

export async function extractReceipt(
  imageBase64: string,
  mimeType: string,
): Promise<ReceiptExtraction> {
  const user = await requireUser();
  const provider = createGeminiProvider(DE_LA_SESION);
  if (!provider) {
    return {
      amount: null,
      date: null,
      merchant: null,
      currency: null,
      confidence: 0,
      configured: false,
    };
  }

  try {
    // Lanza si el hogar llegó al tope del mes.
    const { valor, aviso } = await escanearConCupo(user.id, async () => {
      const res = await provider.vision({ imageBase64, mimeType, prompt: PROMPT });
      const valor = leerExtraccion(res.text);
      return {
        valor,
        leido: !extraccionVacia(valor),
        tokensIn: res.tokensIn,
        tokensOut: res.tokensOut,
      };
    });
    return { ...valor, aviso };
  } catch (err) {
    // Se RELANZA en vez de devolver un extracto vacío. Tragarse el error hacía que un timeout de
    // la visión, un 429 del proveedor y una foto ilegible llegaran al usuario exactamente igual:
    // todos los campos en null y ni una palabra del motivo. El AppError del proveedor ya trae el
    // mensaje específico (IA-503, IA-429…) y `scanReceiptAction` lo propaga tal cual.
    logger.error("extractReceipt fallido", {
      message: err instanceof Error ? err.message : "?",
      detail: err instanceof AppError ? err.detail : undefined,
      mimeType,
    });
    throw err;
  }
}
