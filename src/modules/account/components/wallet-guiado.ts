/**
 * Piezas sin React del flujo guiado de «Pagos con Apple Wallet»: cómo se abren el atajo de iCloud
 * y Atajos, y cómo se copia la llave en el mismo toque que la pide. Solo navegador.
 */
import { capacitorBrowser } from "@/lib/capacitor/native";

/** Abre Atajos y corre el atajo por su nombre. */
export const URL_PROBAR = "shortcuts://run-shortcut?name=Cartera%20%2B%20Pago";
export const URL_ATAJOS = "shortcuts://";
/** Ayuda de «Si no llega nada» (la guía pública del atajo). */
export const URL_AYUDA =
  "https://github.com/AI-Tech-Umbrella-LLC/CR_AI_Tech_Umbrella_CPLUS/blob/main/docs/wallet-atajos.md#si-no-llega-nada";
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
