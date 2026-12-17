/**
 * Piezas sin React del flujo guiado de «Pagos con Apple Wallet»: cómo se abren el atajo de iCloud
 * y Atajos, y cómo se copia la llave en el mismo toque que la pide. Solo navegador.
 */
import { capacitorBrowser } from "@/lib/capacitor/native";

/** Abre Atajos y corre el atajo por su nombre. */
export const URL_PROBAR = "shortcuts://run-shortcut?name=Cartera%20%2B%20Pago";
export const URL_ATAJOS = "shortcuts://";
/** Soporte, al pie de «Si no llega nada». */
export const CORREO_SOPORTE = "support@aitechumbrella.com";
export const PRUEBA_CADA_MS = 3000;
export const PRUEBA_TOPE_MS = 60_000;

/**
 * Enlace https externo (el atajo de iCloud). En el shell nativo, el navegador del sistema dentro
 * de la app (el mismo patrón que los recibos); fuera, una pestaña nueva.
 */
export function abrirEnlaceExterno(url: string): void {
  const browser = capacitorBrowser();
  if (browser) {
    void browser.open({ url }).catch(() => window.open(url, "_blank", "noopener,noreferrer"));
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

/**
 * Esquema `shortcuts://`. SFSafariViewController no abre esquemas propios: se navega la página y
 * el shell (Capacitor) ve un destino ajeno y se lo pasa a iOS, que abre Atajos. En Safari, igual.
 */
export function abrirAtajos(url: string): void {
  window.location.href = url;
}

/**
 * Copia la llave que TODAVÍA no llegó. Safari exige escribir el portapapeles dentro del toque:
 * después del `await` de la acción ya no deja. `ClipboardItem` acepta una promesa, así que se
 * escribe en el toque y el contenido se resuelve cuando la acción vuelve. Si el navegador no lo
 * soporta, se intenta `writeText` al final. Devuelve si quedó copiada.
 */
export function copiarCuandoLlegue(llave: Promise<string | null>): Promise<boolean> {
  const plano = () =>
    llave.then((t) =>
      t && navigator.clipboard?.writeText
        ? navigator.clipboard.writeText(t).then(
            () => true,
            () => false,
          )
        : false,
    );
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      const blob = llave.then((t) => {
        if (!t) throw new Error("sin llave");
        return new Blob([t], { type: "text/plain" });
      });
      return navigator.clipboard
        .write([new ClipboardItem({ "text/plain": blob })])
        .then(() => true, plano);
    }
  } catch {
    // ClipboardItem sin soporte de promesas: abajo.
  }
  return plano();
}

/** Lo que hace falta de `navigator` para saber si es iOS (se inyecta en los tests). */
export interface NavegadorIOS {
  userAgent: string;
  maxTouchPoints?: number;
}

/**
 * ¿Este dispositivo es un iPhone o iPad? Solo ahí sirven `shortcuts://` y el enlace de iCloud.
 *
 *  · El shell de Capacitor manda: «ios» sí, «android» no.
 *  · En el navegador: iPhone, iPad o iPod en el user agent.
 *  · iPadOS 13+ se presenta como «Macintosh» (Safari de escritorio): se distingue de una Mac por
 *    la pantalla táctil (`maxTouchPoints` > 1; una Mac da 0).
 */
export function esDispositivoIOS(
  nav: NavegadorIOS,
  shell: "ios" | "android" | "web" = "web",
): boolean {
  if (shell === "ios") return true;
  if (shell === "android") return false;
  const ua = nav.userAgent;
  if (ua.includes("iPhone") || ua.includes("iPad") || ua.includes("iPod")) return true;
  return ua.includes("Macintosh") && (nav.maxTouchPoints ?? 0) > 1;
}
