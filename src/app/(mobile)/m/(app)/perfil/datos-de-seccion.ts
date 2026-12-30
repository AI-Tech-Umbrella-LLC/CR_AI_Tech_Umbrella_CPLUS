import "server-only";

import { redirect } from "next/navigation";

import { isSupabaseConfigured } from "@/lib/auth/session";
import { isEmailConfigured } from "@/lib/email/send";
import { mShellV2Enabled } from "@/lib/flags";
import { getUserTimezone } from "@/lib/time/user-time";
import type { AccountInfo } from "@/modules/account/services/account-service";
import { getCorreoRegistraSolo } from "@/modules/account/services/correo-solo-service";
import { getOrCreateIngestAddress } from "@/modules/account/services/ingest-address-service";
import {
  EMPTY_NOTICES,
  listMyIngestNotices,
} from "@/modules/account/services/ingest-notices-service";
import { listUltimosAvisos } from "@/modules/account/services/ultimos-avisos-service";
import { getWalletSettings } from "@/modules/account/services/wallet-service";
import { listHouseholdMembers } from "@/modules/personal-profile/services/household-members-service";

import type { ConfiguracionManager } from "./configuracion-manager";

/**
 * Lo que leen las secciones de Cuenta (M6 · paso 16 · PR 5). Cada sección es su propia ruta, así
 * que cada una lee solo lo suyo y carga solo sus componentes. Las mismas lecturas que la pantalla
 * de siempre, con el mismo criterio: si algo falla, la sección degrada y no se rompe.
 */

type PropsDeConfiguracion = Parameters<typeof ConfiguracionManager>[0];

/** Sin el shell v2, Cuenta es la pantalla de siempre: las secciones no existen. */
export function exigirShellV2() {
  if (!mShellV2Enabled()) redirect("/m/perfil");
}

export async function zonaHorariaGuardada(): Promise<string | null> {
  return isSupabaseConfigured() ? await getUserTimezone().catch(() => null) : null;
}

/**
 * Las props de `ConfiguracionManager` para una sección: lo de la cuenta, lo que se pida y el
 * resto vacío. Los bloques que la sección no muestra no las leen.
 */
export function propsDeConfiguracion(
  acc: AccountInfo,
  extra: Partial<PropsDeConfiguracion> & Pick<PropsDeConfiguracion, "bloques">,
): PropsDeConfiguracion {
  return {
    currency: acc.currency,
    timezone: null,
    notifications: acc.notifications,
    avisoDeGastos: acc.avisoDeGastos,
    ingestAddress: null,
    registraSolo: null,
    ultimosAvisos: [],
    ingestNotices: EMPTY_NOTICES,
    wallet: null,
    walletShortcutUrl: null,
    walletShortcut27Url: null,
    household: null,
    emailConfigured: isEmailConfigured(),
    ...extra,
  };
}

/** Correo y Wallet: la dirección de ingesta, sus avisos y el atajo de Apple Wallet. */
export async function datosDeCorreoYWallet(): Promise<Partial<PropsDeConfiguracion>> {
  if (!isSupabaseConfigured()) return {};
  const ingestAddress = await getOrCreateIngestAddress().catch(() => null);
  const [ingestNotices, registraSolo, ultimosAvisos, wallet] = await Promise.all([
    listMyIngestNotices().catch(() => EMPTY_NOTICES),
    ingestAddress ? getCorreoRegistraSolo().catch(() => null) : Promise.resolve(null),
    ingestAddress ? listUltimosAvisos().catch(() => []) : Promise.resolve([]),
    getWalletSettings().catch(() => null),
  ]);
  return {
    ingestAddress,
    ingestNotices,
    registraSolo,
    ultimosAvisos,
    wallet,
    walletShortcutUrl: process.env.NEXT_PUBLIC_WALLET_SHORTCUT_URL || null,
    walletShortcut27Url: process.env.NEXT_PUBLIC_WALLET_SHORTCUT_27_URL || null,
  };
}

/** Plan y hogar: los miembros del hogar. */
export async function datosDelHogar(): Promise<Partial<PropsDeConfiguracion>> {
  if (!isSupabaseConfigured()) return {};
  return { household: await listHouseholdMembers().catch(() => null) };
}
