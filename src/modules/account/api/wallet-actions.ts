"use server";

/**
 * Acciones de «Pagos con Apple Wallet» (Configuración web y /m perfil). El token en
 * claro viaja solo en la respuesta de activar/regenerar y la UI lo muestra una vez.
 */
import { z } from "zod";
import { revalidarRuta } from "@/lib/revalidation/rutas-espejo";
import { isSupabaseConfigured } from "@/lib/auth/session";
import { logger } from "@/lib/logger";
import {
  emitirTokenWallet,
  getWalletUltimoUso,
  setWalletAutoConfirm,
  setWalletImport,
} from "@/modules/account/services/wallet-service";

export type WalletActionResult = { ok: boolean; token?: string; message?: string };

const MSG_ERROR = "No pudimos guardar el cambio. Probá de nuevo.";

function revalidar(): void {
  revalidarRuta("/configuracion");
  revalidarRuta("/m/perfil");
}

/** Enciende la importación y emite el token del atajo (se muestra una vez). */
export async function activarWalletAction(): Promise<WalletActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: MSG_ERROR };
  try {
    await setWalletImport(true);
    const token = await emitirTokenWallet();
    revalidar();
    return { ok: true, token };
  } catch (err) {
    logger.error("wallet: activar fallido", { message: err instanceof Error ? err.message : "?" });
    return { ok: false, message: MSG_ERROR };
  }
}

/** Apaga la importación y revoca el token: el atajo deja de registrar. */
export async function desactivarWalletAction(): Promise<WalletActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: MSG_ERROR };
  try {
    await setWalletImport(false);
    revalidar();
    return { ok: true };
  } catch (err) {
    logger.error("wallet: desactivar fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: MSG_ERROR };
  }
}

/** «Revocar y generar nuevo»: el token anterior deja de servir al instante. */
export async function regenerarTokenWalletAction(): Promise<WalletActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: MSG_ERROR };
  try {
    const token = await emitirTokenWallet();
    revalidar();
    return { ok: true, token };
  } catch (err) {
    logger.error("wallet: regenerar fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: MSG_ERROR };
  }
}

export async function setWalletAutoConfirmAction(on: unknown): Promise<WalletActionResult> {
  const parsed = z.boolean().safeParse(on);
  if (!parsed.success || !isSupabaseConfigured()) return { ok: false, message: MSG_ERROR };
  try {
    await setWalletAutoConfirm(parsed.data);
    revalidar();
    return { ok: true };
  } catch (err) {
    logger.error("wallet: auto-confirmar fallido", {
      message: err instanceof Error ? err.message : "?",
    });
    return { ok: false, message: MSG_ERROR };
  }
}

/** «Probar conexión»: el último pago recibido, para ver si el atajo llegó. Solo lectura. */
export async function ultimoUsoWalletAction(): Promise<{ ok: boolean; ultimoUso: string | null }> {
  if (!isSupabaseConfigured()) return { ok: false, ultimoUso: null };
  try {
    const ultimoUso = await getWalletUltimoUso();
    return ultimoUso === undefined ? { ok: false, ultimoUso: null } : { ok: true, ultimoUso };
  } catch {
    return { ok: false, ultimoUso: null };
  }
}
