"use server";

/**
 * Server Actions de los avisos push: registrar y olvidar el teléfono desde el que se llama. Todavía
 * no las llama nadie (falta el plugin nativo, ver docs/push.md).
 *
 * Devuelven en vez de lanzar, como las del ritmo: que falle el registro no puede romper la pantalla.
 * Los argumentos vienen del cliente y se tratan como desconocidos.
 */
import { logger } from "@/lib/logger";

/** Los mismos límites que el check de la tabla. */
function tokenValido(token: unknown): token is string {
  return (
    typeof token === "string" && token.length >= 32 && token.length <= 2048 && !/\s/.test(token)
  );
}

async function idDeSesion(): Promise<string | null> {
  const { getUser } = await import("@/lib/auth/session");
  return (await getUser())?.id ?? null;
}

/** Solo el motivo: nunca el token. */
function registrarFallo(accion: string, err: unknown): void {
  logger.warn(`${accion} fallido`, { motivo: err instanceof Error ? err.message : "?" });
}

export async function registrarDispositivoAction(dispositivo: {
  plataforma: "ios" | "android";
  token: string;
}): Promise<{ ok: boolean }> {
  try {
    const plataforma: unknown = dispositivo?.plataforma;
    const token: unknown = dispositivo?.token;
    if ((plataforma !== "ios" && plataforma !== "android") || !tokenValido(token)) {
      return { ok: false };
    }
    const userId = await idDeSesion();
    if (!userId) return { ok: false };
    const { registrarDispositivo } = await import("@/lib/push/devices");
    await registrarDispositivo(userId, plataforma, token);
    return { ok: true };
  } catch (err) {
    registrarFallo("registrarDispositivoAction", err);
    return { ok: false };
  }
}

export async function olvidarDispositivoAction(token: string): Promise<{ ok: boolean }> {
  try {
    if (!tokenValido(token)) return { ok: false };
    const userId = await idDeSesion();
    if (!userId) return { ok: false };
    const { olvidarDispositivo } = await import("@/lib/push/devices");
    await olvidarDispositivo(userId, token);
    return { ok: true };
  } catch (err) {
    registrarFallo("olvidarDispositivoAction", err);
    return { ok: false };
  }
}
