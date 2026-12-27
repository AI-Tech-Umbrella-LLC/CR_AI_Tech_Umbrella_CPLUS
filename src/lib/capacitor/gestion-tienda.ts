import { capacitorBrowser, capacitorPlatform } from "@/lib/capacitor/native";
import { urlDeGestion } from "@/lib/capacitor/purchases-sesion";
import { GESTION_TIENDA, type Tienda } from "@/lib/billing/aviso-tienda-borrado";

/**
 * Abre la página de suscripciones de la tienda.
 *
 * En Android NO va por el Custom Tab: `play.google.com` lo reclama la app Play Store, así que
 * Chrome le pasa la URL y el tab queda vacío detrás. Al cerrar Play Store se volvía a ese tab
 * en blanco varios segundos antes de ver la app. Navegando el WebView a la URL, Capacitor ve un
 * host ajeno y lanza un intent ACTION_VIEW (`Bridge.launchIntent`): Play Store abre directo y
 * el WebView no se mueve de la pantalla.
 *
 * En iOS sigue el navegador in-app (SFSafariViewController), que no tiene ese problema. Fuera de
 * la app nativa, una pestaña nueva.
 */
export async function abrirGestionTienda(url: string): Promise<void> {
  if (capacitorPlatform() === "android") {
    window.location.href = url;
    return;
  }
  const browser = capacitorBrowser();
  if (browser) await browser.open({ url }).catch(() => window.open(url, "_blank"));
  else window.open(url, "_blank");
}

/**
 * Abre las suscripciones de UNA tienda concreta (la que cobra, no la del dispositivo). La
 * `managementURL` de RevenueCat solo sirve si este dispositivo es de esa misma tienda; si no
 * (web, o un iPhone con una suscripción de Play), va la página pública de la tienda.
 */
export async function abrirSuscripcionesDeTienda(tienda: Tienda): Promise<void> {
  const enEsaTienda = capacitorPlatform() === tienda;
  const url = (enEsaTienda ? await urlDeGestion() : null) ?? GESTION_TIENDA[tienda];
  await abrirGestionTienda(url);
}
