/**
 * La regla del paso de Apple al borrar la cuenta (TN3194), separada de la UI para testearla.
 *
 * - Cuenta con Apple + iOS nativo → se pide la hoja de Apple. Si la persona la cancela, el
 *   borrado NO sigue. Si la hoja falla por otra cosa, el borrado sigue sin código (el servidor
 *   registra que no pudo revocar): no se deja a nadie atrapado en una cuenta que pidió borrar.
 * - Fuera de iOS (web, Android), o cuenta sin Apple → se borra sin hoja; si tenía Apple, el
 *   servidor registra que no se pudo revocar.
 */
import type { CodigoAppleResult } from "./apple-native";

export type PasoApple = { seguir: false } | { seguir: true; code?: string };

export async function pasoAppleAntesDeBorrar(input: {
  apple: boolean;
  plataforma: "ios" | "android" | "web";
  pedirCodigo: () => Promise<CodigoAppleResult>;
}): Promise<PasoApple> {
  if (!input.apple || input.plataforma !== "ios") return { seguir: true };
  const r = await input.pedirCodigo();
  if (r.ok) return { seguir: true, code: r.code };
  if (r.cancelled) return { seguir: false };
  return { seguir: true };
}
