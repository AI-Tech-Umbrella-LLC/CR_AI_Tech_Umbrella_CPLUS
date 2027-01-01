/**
 * La cuenta de RevenueCat en este teléfono: vincularla al abrir la app, desvincularla al cerrar
 * sesión, restaurar compras y abrir la gestión de la tienda. Solo cliente; fuera de la app nativa,
 * o sin la key pública, todo es no-op.
 *
 * Va aparte de `purchases.ts` porque esto se carga al arrancar TODA pantalla de /m, y ofrecer y
 * comprar traen además los planes, con sus textos y precios (9 kB). Por eso este archivo no
 * importa nada de `@/lib/plan` ni de `@/lib/billing`.
 */
import {
  capacitorPlatform,
  capacitorPurchases,
  isCapacitor,
  type PurchasesCustomerInfo,
  type PurchasesPlugin,
} from "@/lib/capacitor/native";

/** Las NEXT_PUBLIC_* se inlinean en build: hay que nombrarlas literalmente. */
function apiKey(): string | null {
  const p = capacitorPlatform();
  const key =
    p === "ios"
      ? process.env.NEXT_PUBLIC_REVENUECAT_IOS_KEY
      : p === "android"
        ? process.env.NEXT_PUBLIC_REVENUECAT_ANDROID_KEY
        : undefined;
  return key && key.trim() ? key.trim() : null;
}

/** Una sola configuración en vuelo: el layout puede montarse dos veces seguidas. */
let enCurso: Promise<PurchasesPlugin | null> | null = null;

async function asegurar(userId: string): Promise<PurchasesPlugin | null> {
  const plugin = capacitorPurchases();
  if (!isCapacitor() || !plugin) {
    console.warn("[compras] fuera de la app nativa: sin compras");
    return null;
  }
  const key = apiKey();
  if (!key) {
    console.warn("[compras] falta la key pública de RevenueCat de esta plataforma");
    return null;
  }
  // El SDK nativo sobrevive a las recargas de la WebView: se le pregunta a él, no a una
  // variable de este módulo, si ya está configurado y con quién.
  const { isConfigured } = await plugin.isConfigured();
  if (!isConfigured) {
    await plugin.configure({ apiKey: key, appUserID: userId });
    return plugin;
  }
  const { appUserID } = await plugin.getAppUserID();
  if (appUserID !== userId) await plugin.logIn({ appUserID: userId });
  return plugin;
}

/** Idempotente. Se llama al montar el layout autenticado del móvil. */
export function configurarCompras(userId: string): Promise<PurchasesPlugin | null> {
  if (!enCurso) {
    enCurso = asegurar(userId).catch((err: unknown) => {
      console.warn("[compras] no se pudo configurar RevenueCat", err);
      return null;
    });
    // Que la próxima llamada vuelva a preguntar (otro usuario, o un reintento tras un fallo).
    void enCurso.finally(() => {
      enCurso = null;
    });
  }
  return enCurso;
}

/** El plugin ya configurado, o null. Lo usa también `purchases.ts`. */
export async function pluginListo(): Promise<PurchasesPlugin | null> {
  const plugin = capacitorPurchases();
  if (!isCapacitor() || !plugin) return null;
  // Si la configuración del layout sigue en vuelo, se la espera: sin ella el SDK rechaza.
  if (enCurso) await enCurso;
  try {
    const { isConfigured } = await plugin.isConfigured();
    return isConfigured ? plugin : null;
  } catch {
    return null;
  }
}

/** Antes de cerrar sesión: que la próxima cuenta no herede las compras de ésta. Best-effort. */
export async function cerrarSesionCompras(): Promise<void> {
  try {
    const plugin = await pluginListo();
    if (plugin) await plugin.logOut();
  } catch (err) {
    // logOut rechaza si el usuario actual ya es anónimo: no impide cerrar sesión.
    console.warn("[compras] logOut de RevenueCat", err);
  }
}

/** Restaura las compras de la cuenta de la tienda. `activa`: si quedó algún entitlement vivo. */
export async function restaurar(): Promise<
  { ok: true; activa: boolean } | { ok: false; error: string }
> {
  const plugin = await pluginListo();
  if (!plugin) return { ok: false, error: "Las compras no están disponibles en este momento." };
  try {
    const { customerInfo } = await plugin.restorePurchases();
    return { ok: true, activa: tieneAcceso(customerInfo) };
  } catch (err) {
    console.warn("[compras] restorePurchases", err);
    return { ok: false, error: "No se pudieron restaurar las compras. Intentá de nuevo." };
  }
}

/** La página de gestión de la suscripción que da la tienda, si RevenueCat la conoce. */
export async function urlDeGestion(): Promise<string | null> {
  const plugin = await pluginListo();
  if (!plugin) return null;
  try {
    const { customerInfo } = await plugin.getCustomerInfo();
    return customerInfo.managementURL;
  } catch {
    return null;
  }
}

/**
 * ¿Queda algún permiso vivo? Se mira la fecha, no solo que esté en `active`: si Google Play ya no
 * tiene la compra, el SDK devuelve lo último que guardó, y ahí una suscripción vencida hace horas
 * sigue figurando como activa.
 */
function tieneAcceso(info: PurchasesCustomerInfo): boolean {
  return Object.values(info.entitlements.active).some(
    ({ expirationDateMillis: fin }) => fin == null || fin > Date.now(),
  );
}
