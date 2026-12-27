/**
 * Puente mínimo hacia Capacitor para el sitio remoto (no bundleado con Capacitor).
 *
 * El runtime nativo de Capacitor INYECTA `window.Capacitor` en la WebView incluso
 * cuando esta carga una URL remota (server.url = carteraplus.aitechumbrella.com). Por eso el
 * sitio puede llamar a los plugins vía `window.Capacitor.Plugins.*` SIN importar los
 * npm de `@capacitor/*` en el bundle de Next: los plugins viven en el shell nativo
 * (mobile-shell). Fuera de la app (web normal / SSR) todo degrada a no-op / null, así
 * que el build y el runtime web no se ven afectados.
 *
 * Se usa solo desde componentes cliente (/m/login). Los tipos son un subconjunto
 * mínimo de las superficies de @capacitor/app y @capacitor/browser que consumimos.
 */

export type PluginListenerHandle = { remove: () => Promise<void> };

type AppUrlOpenEvent = { url: string };

/** `canGoBack` lo calcula Capacitor con el historial de la WebView, no el de Next. */
type BackButtonEvent = { canGoBack: boolean };

type CapacitorAppPlugin = {
  addListener(
    eventName: "appUrlOpen",
    listener: (event: AppUrlOpenEvent) => void,
  ): Promise<PluginListenerHandle>;
  /** Botón Atrás de Android. Registrar un listener DESACTIVA el comportamiento por
   *  defecto de Capacitor (history.back() o cerrar la app): a partir de ahí lo decide
   *  el listener. Solo existe en Android. */
  addListener(
    eventName: "backButton",
    listener: (event: BackButtonEvent) => void,
  ): Promise<PluginListenerHandle>;
  /** Cierra la app. Solo Android: en iOS, salir por código es causal de rechazo. */
  exitApp(): Promise<void>;
};

type CapacitorBrowserPlugin = {
  open(options: { url: string }): Promise<void>;
  close(): Promise<void>;
};

/** Subconjunto de @capgo/capacitor-social-login que consumimos (login Google y Apple nativos
 *  por idToken). El plugin vive en el shell nativo (mobile-shell); aquí solo tipamos el puente. */
type SocialLoginPlugin = {
  initialize(options: {
    google?: { iOSClientId?: string; webClientId?: string; mode?: "online" | "offline" };
    /** En iOS `redirectUrl: ""` evita el redirect y `clientId` no hace falta: usa el bundle id.
     *  `useProperTokenExchange` no se toca —el idToken viene igual en los dos modos y es lo
     *  único que canjeamos con Supabase—. */
    apple?: { clientId?: string; redirectUrl?: string; useProperTokenExchange?: boolean };
  }): Promise<void>;
  login(options: {
    provider: "google" | "apple";
    options?: { nonce?: string; scopes?: string[] };
  }): Promise<{
    provider: string;
    result: {
      idToken?: string | null;
      /** Apple manda el nombre SOLO en el primer login de cada Apple ID. Google no lo manda
       *  por esta vía. Opcional en el tipo porque depende del proveedor. */
      profile?: {
        email?: string | null;
        givenName?: string | null;
        familyName?: string | null;
      };
      /** Apple en iOS, con `useProperTokenExchange` (que NO usamos): el authorizationCode. */
      authorizationCode?: string | null;
      /** Apple en iOS SIN `useProperTokenExchange` (nuestro caso): `token` ES el authorizationCode
       *  (AppleProvider.swift, modo legacy). */
      accessToken?: { token?: string | null } | null;
    };
  }>;
  logout(options: { provider: "google" | "apple" }): Promise<void>;
};

/** Subconjunto de @capacitor/splash-screen: solo hide() (la intro web toma el relevo). */
type SplashScreenPlugin = {
  hide(options?: { fadeOutDuration?: number }): Promise<void>;
};

/**
 * Subconjunto de @revenuecat/purchases-capacitor (compras dentro de la app), común a la 11.3.2
 * del build 1 de las tiendas y a la 14.2.0 del build 2: las firmas no cambiaron. Las firmas
 * salen de su `definitions.d.ts`; solo están los campos que leemos. El plugin no trae
 * `showManageSubscriptions`: para gestionar se usa `customerInfo.managementURL`.
 */
export type PurchasesStoreProduct = {
  readonly identifier: string;
  readonly title: string;
  /** El precio formateado por la tienda, con su moneda. Es el ÚNICO precio que se muestra. */
  readonly priceString: string;
  /**
   * El mismo precio como número, en la moneda de la tienda. No se muestra: solo sirve para
   * calcular cuánto se ahorra con el anual frente al mensual (misma tienda, misma moneda).
   */
  readonly price: number;
  /**
   * Precio introductorio (también la prueba gratis, con `price` 0). En iOS es lo que configura
   * App Store Connect; si la persona puede usarlo lo dice la consulta de elegibilidad del plugin.
   */
  readonly introPrice: PurchasesIntroPrice | null;
  /** Opción de suscripción por defecto. Solo Google Play; null en iOS. */
  readonly defaultOption: SubscriptionOption | null;
};

/** `PurchasesIntroPrice` de purchases-typescript-internal-esm 17.25.0 y 20.14.0 (offerings.d.ts). */
export type PurchasesIntroPrice = {
  /** Precio en la moneda local. */
  readonly price: number;
  /** El precio formateado, con su moneda. */
  readonly priceString: string;
  /** Cuántos períodos de facturación dura el descuento, p. ej. 3. */
  readonly cycles: number;
  /** El período de facturación del descuento, en ISO 8601. */
  readonly period: string;
  /** Unidad del período: DAY, WEEK, MONTH o YEAR. */
  readonly periodUnit: string;
  /** Cuántas unidades tiene el período. */
  readonly periodNumberOfUnits: number;
};

/** `Period` de purchases-typescript-internal-esm 17.25.0 y 20.14.0. */
export type PurchasesPeriod = {
  readonly unit: "DAY" | "WEEK" | "MONTH" | "YEAR" | "UNKNOWN";
  readonly value: number;
  /** El período en ISO 8601, p. ej. «P2W». */
  readonly iso8601: string;
};

/** `PricingPhase` de purchases-typescript-internal-esm 17.25.0 y 20.14.0 (sin los campos que no leemos). */
export type PricingPhase = {
  readonly billingPeriod: PurchasesPeriod;
  /** Cuántas veces se repite la fase; null si es infinita. */
  readonly billingCycleCount: number | null;
};

/** `SubscriptionOption` de Google Play (purchases-typescript-internal-esm 17.25.0 y 20.14.0), lo que leemos. */
export type SubscriptionOption = {
  readonly id: string;
  /** La fase gratis de la opción, si la tiene. */
  readonly freePhase: PricingPhase | null;
};

/**
 * `INTRO_ELIGIBILITY_STATUS` de purchases-typescript-internal-esm 17.25.0 y 20.14.0. Android siempre
 * contesta 0 (desconocido).
 */
export const INTRO_ELIGIBILITY_STATUS = {
  UNKNOWN: 0,
  INELIGIBLE: 1,
  ELIGIBLE: 2,
  NO_INTRO_OFFER_EXISTS: 3,
} as const;

export type IntroEligibilityStatus =
  (typeof INTRO_ELIGIBILITY_STATUS)[keyof typeof INTRO_ELIGIBILITY_STATUS];

/** `IntroEligibility` de purchases-typescript-internal-esm 17.25.0 y 20.14.0. */
export type IntroEligibility = {
  readonly status: IntroEligibilityStatus;
  readonly description: string;
};

export type PurchasesPackage = {
  readonly identifier: string;
  readonly product: PurchasesStoreProduct;
};

export type PurchasesOffering = {
  readonly identifier: string;
  readonly availablePackages: PurchasesPackage[];
};

export type PurchasesCustomerInfo = {
  readonly entitlements: { readonly active: { readonly [id: string]: unknown } };
  readonly managementURL: string | null;
};

export type PurchasesPlugin = {
  configure(configuration: { apiKey: string; appUserID?: string | null }): Promise<void>;
  isConfigured(): Promise<{ isConfigured: boolean }>;
  getAppUserID(): Promise<{ appUserID: string }>;
  logIn(options: { appUserID: string }): Promise<{ customerInfo: PurchasesCustomerInfo }>;
  logOut(): Promise<{ customerInfo: PurchasesCustomerInfo }>;
  getOfferings(): Promise<{
    readonly current: PurchasesOffering | null;
    /** Todas las ofertas del proyecto, por identificador (`default`, `tiers_v2`…). */
    readonly all?: { readonly [identifier: string]: PurchasesOffering };
  }>;
  purchasePackage(options: {
    aPackage: PurchasesPackage;
    /** Solo Google Play: de qué producto se cambia y cómo. */
    googleProductChangeInfo?: { oldProductIdentifier: string; prorationMode?: number } | null;
  }): Promise<{ productIdentifier: string; customerInfo: PurchasesCustomerInfo }>;
  restorePurchases(): Promise<{ customerInfo: PurchasesCustomerInfo }>;
  getCustomerInfo(): Promise<{ customerInfo: PurchasesCustomerInfo }>;
  /** Solo iOS da una respuesta útil. Rechaza si falla la consulta. */
  checkTrialOrIntroductoryPriceEligibility(options: {
    productIdentifiers: string[];
  }): Promise<{ [productId: string]: IntroEligibility }>;
};

/**
 * Subconjunto de @capacitor/push-notifications 8.1.4 (su `definitions.d.ts`), solo lo que usamos.
 * Hechos del plugin que el cliente (`push.ts`) tiene en cuenta:
 *  · En Android 12 o anterior `checkPermissions` y `requestPermissions` dan siempre "granted".
 *  · `register()` no pregunta nada; el token llega por el evento "registration", que en iOS NO se
 *    guarda: el listener va puesto antes de llamar a `register()`.
 *  · "pushNotificationActionPerformed" SÍ se guarda hasta que haya un listener, en las dos
 *    plataformas: así se abre la pantalla del aviso aunque la app estuviera cerrada.
 */
export type PushPermissionState = "prompt" | "prompt-with-rationale" | "granted" | "denied";

/** Lo que trae un toque sobre un aviso. La ruta viaja en `notification.data.ruta`. */
export type PushActionPerformed = {
  actionId: string;
  notification: { data?: unknown };
};

export type PushNotificationsPlugin = {
  checkPermissions(): Promise<{ receive: PushPermissionState }>;
  requestPermissions(): Promise<{ receive: PushPermissionState }>;
  register(): Promise<void>;
  /** Borra el token de Firebase en Android y se da de baja de APNs en iOS. */
  unregister(): Promise<void>;
  /** Solo Android 8+. Importancia 3 = suena y aparece, sin asomarse encima de lo que se ve. */
  createChannel(channel: {
    id: string;
    name: string;
    importance?: 1 | 2 | 3 | 4 | 5;
  }): Promise<void>;
  addListener(
    eventName: "registration",
    listener: (token: { value: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "registrationError",
    listener: (error: { error: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "pushNotificationActionPerformed",
    listener: (accion: PushActionPerformed) => void,
  ): Promise<PluginListenerHandle>;
};

/**
 * Subconjunto de @capacitor/haptics 8.0.3 (su `definitions.d.ts`), solo lo que usamos. Quien decide
 * cuándo vibrar es `haptica.ts`.
 */
export type HapticsPlugin = {
  impact(options: { style: "LIGHT" }): Promise<void>;
  notification(options: { type: "SUCCESS" }): Promise<void>;
  /**
   * La vibración de un selector. En iOS el generador se crea en `selectionStart` y en Android
   * `selectionChanged` no vibra si no hubo `selectionStart`: van los tres, en orden.
   */
  selectionStart(): Promise<void>;
  selectionChanged(): Promise<void>;
  selectionEnd(): Promise<void>;
};

/**
 * El puente propio de accesibilidad (`AccesibilidadCarteraPlugin`, en AppDelegate.swift). Solo
 * iOS: lee «Reducir transparencia» de Ajustes › Accesibilidad, que WebKit no expone como media
 * query, y avisa cuando cambia.
 */
export type AccesibilidadPlugin = {
  estado(): Promise<{ reducirTransparencia: boolean }>;
  addListener(
    eventName: "cambio",
    listener: (event: { reducirTransparencia: boolean }) => void,
  ): Promise<PluginListenerHandle>;
};

/**
 * Subconjunto de @capacitor/status-bar: el color del texto de la barra de estado. `DARK` es para
 * fondos oscuros (texto claro) y `LIGHT` para fondos claros (texto oscuro).
 */
export type StatusBarPlugin = {
  setStyle(options: { style: "DARK" | "LIGHT" }): Promise<void>;
};

/** Cómo está la lectura de avisos de pago en este teléfono. Nunca trae la llave ni un texto leído. */
export type EstadoAvisosAndroid = {
  /** false en teléfonos con poca memoria y Android 10 o anterior: el sistema no lo permite. */
  disponible: boolean;
  /** Tiene el acceso a notificaciones en los ajustes del sistema. */
  acceso: boolean;
  /** La persona aceptó la explicación. */
  aceptado: boolean;
  encendido: boolean;
  llaveId: string;
  /** La cuenta que aceptó; vacío si nadie. */
  cuenta: string;
  /** Los paquetes elegidos. */
  apps: string[];
  /** Milisegundos; 0 = nunca. */
  encendidoDesde: number;
  ultimoEnvio: number;
  ultimoResultado: string;
  /** La última vez que se borró un aviso sin poder mandarlo (venció o no cupo). */
  ultimaPerdida: number;
  pendientes: number;
  /** El binario deja elegir apps de mensajes de texto (el de Google Play no). */
  admiteMensajes: boolean;
};

export type AppDelTelefono = { id: string; nombre: string; mensajes: boolean };

/** Plugin propio del shell de Android (`avisos/AvisosPlugin.java`). */
export type AvisosAndroidPlugin = {
  estado(): Promise<EstadoAvisosAndroid>;
  aceptar(options: { cuenta: string }): Promise<EstadoAvisosAndroid>;
  abrirAcceso(): Promise<void>;
  apps(): Promise<{ apps: AppDelTelefono[] }>;
  guardarApps(options: { apps: string[] }): Promise<EstadoAvisosAndroid>;
  encender(options: { llave: string; llaveId: string }): Promise<EstadoAvisosAndroid>;
  /** Borra la llave, lo que esperaba salir, las apps y la aceptación. */
  apagar(): Promise<EstadoAvisosAndroid>;
  /** Al abrir la app: si lo encendió otra cuenta, o ya no está vigente, hace lo mismo que `apagar`. */
  cuidar(options: { cuenta: string; vigente: boolean }): Promise<EstadoAvisosAndroid>;
};

type CapacitorBridge = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  /** true si el binario trae el plugin nativo con ese nombre. */
  isPluginAvailable?: (name: string) => boolean;
  Plugins?: {
    App?: CapacitorAppPlugin;
    Browser?: CapacitorBrowserPlugin;
    SocialLogin?: SocialLoginPlugin;
    SplashScreen?: SplashScreenPlugin;
    Purchases?: PurchasesPlugin;
    PushNotifications?: PushNotificationsPlugin;
    Haptics?: HapticsPlugin;
    AccesibilidadCartera?: AccesibilidadPlugin;
    StatusBar?: StatusBarPlugin;
    AvisosDePago?: AvisosAndroidPlugin;
  };
};

declare global {
  interface Window {
    Capacitor?: CapacitorBridge;
  }
}

function bridge(): CapacitorBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return window.Capacitor;
}

/** true solo cuando el código corre DENTRO de la app Capacitor (WebView nativo). */
export function isCapacitor(): boolean {
  return bridge()?.isNativePlatform?.() === true;
}

/** Plugin App (deep links / appUrlOpen). null fuera de la app nativa. */
export function capacitorApp(): CapacitorAppPlugin | null {
  return bridge()?.Plugins?.App ?? null;
}

/**
 * Plataforma donde corre el código. `"web"` fuera de Capacitor (navegador normal y SSR).
 *
 * Hace falta porque hay comportamiento que es de UNA plataforma, no de "la app": el botón
 * Atrás existe solo en Android, y `isCapacitor()` no alcanza para distinguirlo de iOS.
 */
export function capacitorPlatform(): "ios" | "android" | "web" {
  const p = bridge()?.getPlatform?.();
  return p === "ios" || p === "android" ? p : "web";
}

/** Plugin Browser (navegador del sistema: Custom Tabs / SFSafariViewController). null fuera de la app nativa. */
export function capacitorBrowser(): CapacitorBrowserPlugin | null {
  return bridge()?.Plugins?.Browser ?? null;
}

/** Plugin SocialLogin (@capgo) para el login Google nativo por idToken. null fuera de la app nativa. */
export function capacitorSocialLogin(): SocialLoginPlugin | null {
  return bridge()?.Plugins?.SocialLogin ?? null;
}

/** Oculta el splash nativo (mejor esfuerzo). No-op fuera de la app nativa. La intro web (MobileIntro)
 *  toma el relevo del splash sin gap: crema → crema. */
export function capacitorSplashHide(): void {
  bridge()
    ?.Plugins?.SplashScreen?.hide?.({ fadeOutDuration: 120 })
    ?.catch?.(() => {});
}

/** Plugin Purchases (RevenueCat) para las compras dentro de la app. null fuera de la app nativa. */
export function capacitorPurchases(): PurchasesPlugin | null {
  return bridge()?.Plugins?.Purchases ?? null;
}

/**
 * Plugin PushNotifications. null fuera de la app nativa y en un binario que no lo trae (los que ya
 * están en los teléfonos): ahí no se puede pedir permiso ni registrar nada.
 */
export function capacitorPush(): PushNotificationsPlugin | null {
  const b = bridge();
  if (b?.isNativePlatform?.() !== true) return null;
  if (b.isPluginAvailable && !b.isPluginAvailable("PushNotifications")) return null;
  return b.Plugins?.PushNotifications ?? null;
}

/** Plugin Haptics. null fuera de la app nativa y en un binario que no lo trae, como `capacitorPush`. */
export function capacitorHaptics(): HapticsPlugin | null {
  const b = bridge();
  if (b?.isNativePlatform?.() !== true) return null;
  if (b.isPluginAvailable && !b.isPluginAvailable("Haptics")) return null;
  return b.Plugins?.Haptics ?? null;
}

/**
 * El puente de accesibilidad de iOS. null fuera del iPhone y en un binario que no lo trae (los
 * que ya están en los teléfonos): ahí manda solo el ajuste de la app.
 */
export function capacitorAccesibilidad(): AccesibilidadPlugin | null {
  const b = bridge();
  if (b?.isNativePlatform?.() !== true || b.getPlatform?.() !== "ios") return null;
  if (b.isPluginAvailable && !b.isPluginAvailable("AccesibilidadCartera")) return null;
  return b.Plugins?.AccesibilidadCartera ?? null;
}

/** Plugin StatusBar. null fuera de la app nativa y en un binario que no lo trae, como `capacitorPush`. */
export function capacitorStatusBar(): StatusBarPlugin | null {
  const b = bridge();
  if (b?.isNativePlatform?.() !== true) return null;
  if (b.isPluginAvailable && !b.isPluginAvailable("StatusBar")) return null;
  return b.Plugins?.StatusBar ?? null;
}

/** Avisos de pago. null fuera de la app de Android y en un binario que no trae el plugin. */
export function capacitorAvisosAndroid(): AvisosAndroidPlugin | null {
  const b = bridge();
  return (b?.isPluginAvailable?.("AvisosDePago") && b.Plugins?.AvisosDePago) || null;
}
