import "server-only";

/**
 * Diagnóstico de las llaves de push DESDE DONDE CORRE. Las llaves viven solo en Production de Vercel
 * y no se pueden leer de vuelta: esta es la forma de saber si sirven sin esperar al primer aviso.
 *
 * NO le envía nada a nadie. A cada proveedor se le manda un token INVENTADO, y lo que se espera es
 * que lo rechace por el token y no por la credencial. En FCM va además con `validate_only`.
 *
 * LÍMITE: "ok" dice que la credencial sirve, no que un aviso real vaya a llegar. FCM responde el
 * mismo INVALID_ARGUMENT si el mal armado fuera el mensaje; eso solo lo prueba un envío a un teléfono.
 *
 * NUNCA devuelve una llave, un token ni un identificador de cuenta: solo banderas y códigos cortos.
 */
import { randomBytes } from "node:crypto";
import { enviarApns, firmarJwtApns } from "@/lib/push/apns";
import { configApns, configFcm, hayVariablesApns, hayVariablesFcm } from "@/lib/push/config";
import { enviarFcm, firmarJwtFcm } from "@/lib/push/fcm";
import type { MensajePush, ResultadoEnvio } from "@/lib/push/mensaje";

export type DiagnosticoProveedor = {
  /** Están las variables. */
  configurado: boolean;
  /** Se decodifican y firman. */
  llaveLegible: boolean;
  /** "ok", o por qué no: "sin_config", "llave_ilegible" o "<status> <código>". */
  prueba: string;
  ms: number;
};

export type DiagnosticoPush = {
  region: string | null;
  fcm: DiagnosticoProveedor;
  apns: DiagnosticoProveedor;
  at: string;
};

const MENSAJE: MensajePush = {
  tipo: "registro_diario",
  titulo: "Diagnóstico",
  cuerpo: "Diagnóstico",
  ruta: "/",
  venceEnSegundos: 0,
};

function firma(firmar: () => string): boolean {
  try {
    return firmar().length > 0;
  } catch {
    return false;
  }
}

async function probar(
  configurado: boolean,
  llaveLegible: boolean,
  esperado: string,
  enviar: () => Promise<ResultadoEnvio[]>,
): Promise<DiagnosticoProveedor> {
  const base = { configurado, llaveLegible };
  if (!configurado) return { ...base, prueba: "sin_config", ms: 0 };
  if (!llaveLegible) return { ...base, prueba: "llave_ilegible", ms: 0 };
  const t0 = Date.now();
  const [r] = await enviar();
  const respuesta = `${r?.status ?? "sin_respuesta"} ${r?.motivo ?? r?.clase ?? "?"}`;
  return { ...base, prueba: respuesta === esperado ? "ok" : respuesta, ms: Date.now() - t0 };
}

export async function diagnosticarPush(): Promise<DiagnosticoPush> {
  const cfgFcm = configFcm();
  const cfgApns = configApns();
  const ahoraSeg = Math.floor(Date.now() / 1000);
  // 64 hex: la forma de un token de APNs, y para FCM un token malformado.
  const inventado = randomBytes(32).toString("hex");

  const [fcm, apns] = await Promise.all([
    probar(
      hayVariablesFcm(),
      cfgFcm !== null && firma(() => firmarJwtFcm(cfgFcm, ahoraSeg)),
      "400 INVALID_ARGUMENT",
      () => enviarFcm(cfgFcm!, [inventado], MENSAJE, { validateOnly: true }),
    ),
    probar(
      hayVariablesApns(),
      cfgApns !== null && firma(() => firmarJwtApns(cfgApns, ahoraSeg)),
      "400 BadDeviceToken",
      () => enviarApns(cfgApns!, [inventado], MENSAJE),
    ),
  ]);
  return { region: process.env.VERCEL_REGION ?? null, fcm, apns, at: new Date().toISOString() };
}
