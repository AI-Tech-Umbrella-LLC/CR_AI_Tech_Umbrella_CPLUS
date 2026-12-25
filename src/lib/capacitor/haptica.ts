/**
 * Las vibraciones cortas de la app, con un solo vocabulario: qué se siente se decide acá y no en
 * cada pantalla.
 *  · "guardado": algo quedó guardado.
 *  · "toque": la app recibió una respuesta.
 *
 * Es un acompañamiento: no se espera y no falla nunca. En la web, o en un binario sin el plugin,
 * no hace nada.
 */
import { capacitorHaptics } from "./native";

export type Vibracion = "guardado" | "toque";

export function vibrar(cual: Vibracion): void {
  try {
    const plugin = capacitorHaptics();
    if (!plugin) return;
    const pedido =
      cual === "guardado"
        ? plugin.notification({ type: "SUCCESS" })
        : plugin.impact({ style: "LIGHT" });
    pedido.catch(() => {});
  } catch {
    // Sin vibración, lo que la persona hizo sigue igual.
  }
}
