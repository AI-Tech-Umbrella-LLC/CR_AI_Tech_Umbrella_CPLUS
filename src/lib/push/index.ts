import "server-only";

/**
 * AVISOS PUSH: entregarle un mensaje a una persona en todos sus teléfonos. Android por FCM, iOS
 * directo a APNs. Lo llaman los crons del ritmo y la lectura del correo del banco
 * (`avisar-gastos.ts`), para quien tiene un teléfono registrado (ver docs/push.md).
 *
 * BEST-EFFORT: nunca lanza. Quien llama decide con la cuenta de entregados si usa otro canal.
 */
import { logger } from "@/lib/logger";
import { configApns, configFcm } from "@/lib/push/config";
import { borrarDispositivos, listarDispositivos, type Dispositivo } from "@/lib/push/devices";
import { enviarApns } from "@/lib/push/apns";
import { enviarFcm } from "@/lib/push/fcm";
import type { MensajePush, ResultadoEnvio } from "@/lib/push/mensaje";

export type { MensajePush } from "@/lib/push/mensaje";

/** `dispositivos` cuenta todos los de la persona, también los salteados por falta de llaves. */
export type ResumenPush = { dispositivos: number; entregados: number; muertos: number };

export async function enviarPushAPersona(
  userId: string,
  mensaje: MensajePush,
): Promise<ResumenPush> {
  const resumen: ResumenPush = { dispositivos: 0, entregados: 0, muertos: 0 };
  try {
    const dispositivos = await listarDispositivos(userId);
    resumen.dispositivos = dispositivos.length;
    if (dispositivos.length === 0) return resumen;

    const android = dispositivos.filter((d) => d.platform === "android");
    const ios = dispositivos.filter((d) => d.platform === "ios");
    const fcm = android.length > 0 ? configFcm() : null;
    const apns = ios.length > 0 ? configApns() : null;

    // Un solo log por corrida, no uno por teléfono. Fuera de Production es lo normal.
    const sinConfig = [
      ...(android.length > 0 && !fcm ? ["android"] : []),
      ...(ios.length > 0 && !apns ? ["ios"] : []),
    ];
    if (sinConfig.length > 0) logger.info("push_sin_config", { plataformas: sinConfig });

    const tokens = (ds: Dispositivo[]) => ds.map((d) => d.token);
    const [resAndroid, resIos] = await Promise.all([
      fcm ? enviarFcm(fcm, tokens(android), mensaje) : [],
      apns ? enviarApns(apns, tokens(ios), mensaje) : [],
    ]);

    const muertos: number[] = [];
    const contar = (ds: Dispositivo[], resultados: ResultadoEnvio[]) => {
      resultados.forEach((r, i) => {
        const d = ds[i];
        if (!d) return;
        if (r.clase === "entregado") {
          resumen.entregados += 1;
          return;
        }
        if (r.clase === "token_muerto") muertos.push(d.id);
        // Un teléfono que ya no recibe es rutina; lo demás hay que mirarlo.
        const log = r.clase === "token_muerto" ? logger.info : logger.warn;
        log("push_no_entregado", {
          plataforma: d.platform,
          clase: r.clase,
          status: r.status,
          motivo: r.motivo,
        });
      });
    };
    contar(android, resAndroid);
    contar(ios, resIos);

    resumen.muertos = muertos.length;
    await borrarDispositivos(muertos);
  } catch (err) {
    logger.warn("enviarPushAPersona fallido", {
      motivo: err instanceof Error ? err.message : "?",
    });
  }
  return resumen;
}
