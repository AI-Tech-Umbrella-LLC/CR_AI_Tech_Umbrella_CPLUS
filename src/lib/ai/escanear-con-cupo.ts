import "server-only";

import {
  avisoDeEscaneos,
  mensajeDeIlegibles,
  mensajeDeTope,
  mesDeEscaneos,
  topeDeEscaneos,
} from "@/lib/ai/cupo-escaneos";
import { DE_LA_SESION, exigirPermisoIA } from "@/lib/ai/permiso/candado";
import { assertDerechoConPlazo } from "@/lib/auth/feature-gate";
import { assertTokenBudget, recordUsage } from "@/lib/ai/usage";
import { readEffectivePlan } from "@/lib/auth/effective-plan";
import { isSupabaseConfigured } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type Lectura<T> = { valor: T; leido: boolean; tokensIn: number; tokensOut: number };
type Resultado = "leido" | "ilegible" | "fallo";
type Reserva = { aviso: string | null; cerrar: (r: Resultado, tokens: number) => Promise<void> };

/**
 * Lee un recibo descontándolo del cupo del hogar. Es la única puerta: la usan el chat y Gastos.
 *
 * En los planes con tope, el escaneo NO gasta las consultas de My Agent C+: el plan promete las dos
 * cosas por separado. En los demás, o si el contador no está disponible, vale el cupo de IA de la
 * persona, como antes: un contador caído no puede dejar a nadie sin escanear, ni sin límite.
 */
export async function escanearConCupo<T>(
  userId: string,
  leer: () => Promise<Lectura<T>>,
): Promise<{ valor: T; aviso: string | null }> {
  // Antes de reservar: quien no permitió la IA no aparta cupo del hogar, y se le pide el permiso
  // aunque ya no queden escaneos.
  await exigirPermisoIA(DE_LA_SESION);
  // Escanear es un derecho del plan (M6 · paso 16 · PR 6): quien no lo tiene lo sigue usando con
  // aviso hasta el fin del plazo, y después no aparta cupo. Acá, para que el chat y Gastos —las
  // dos puertas— lo cumplan igual.
  const delPlan = await assertDerechoConPlazo("receipt_scanner");
  const reserva = await reservar(userId);
  if (!reserva) {
    await assertTokenBudget(userId);
    const r = await leer();
    await recordUsage(userId, r.tokensIn, r.tokensOut);
    return { valor: r.valor, aviso: delPlan };
  }

  let r: Lectura<T>;
  try {
    r = await leer();
  } catch (err) {
    await reserva.cerrar("fallo", 0);
    throw err;
  }
  await reserva.cerrar(r.leido ? "leido" : "ilegible", r.tokensIn + r.tokensOut);
  const delCupo = r.leido ? reserva.aviso : null;
  return { valor: r.valor, aviso: [delPlan, delCupo].filter(Boolean).join(" ") || null };
}

/** Aparta un escaneo. `null` = este caso no va por el contador. Lanza si el hogar llegó al tope. */
async function reservar(userId: string): Promise<Reserva | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const db = createServiceRoleClient();
    const tope = topeDeEscaneos(await readEffectivePlan(db, userId));
    if (tope === null) return null;

    const { periodo, renueva } = mesDeEscaneos(new Date());
    const { data, error } = await db.rpc("reservar_escaneo", {
      p_user: userId,
      p_periodo: periodo,
      p_tope: tope,
    });
    const fila = data?.[0];
    if (error || !fila) {
      logger.warn("contador de escaneos no disponible; vale el cupo de IA", { code: error?.code });
      return null;
    }
    if (fila.estado === "tope") throw new AppError("RATE_LIMITED", mensajeDeTope(tope, renueva));
    if (fila.estado === "ilegibles") {
      throw new AppError("RATE_LIMITED", mensajeDeIlegibles(renueva));
    }
    if (fila.estado !== "ok") return null;

    return {
      aviso: avisoDeEscaneos(fila.usados, tope, renueva),
      cerrar: async (resultado, tokens) => {
        const { error: e } = await db.rpc("cerrar_escaneo", {
          p_titular: fila.titular,
          p_periodo: periodo,
          p_resultado: resultado,
          p_tokens: Math.max(0, Math.round(tokens)),
        });
        if (e) logger.warn("cerrar_escaneo fallido", { code: e.code, resultado });
      },
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    logger.warn("reservar escaneo fallido; vale el cupo de IA", {
      message: err instanceof Error ? err.message : "?",
    });
    return null;
  }
}
