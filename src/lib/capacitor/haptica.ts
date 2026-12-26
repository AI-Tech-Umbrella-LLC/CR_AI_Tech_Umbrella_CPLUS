/**
 * Las vibraciones cortas de la app, con un solo vocabulario: qué se siente se decide acá y no en
 * cada pantalla.
 *  · "guardado": algo quedó guardado.
 *  · "toque": la app recibió una respuesta.
 *  · "seleccion": se eligió una opción o se cruzó un umbral (el tic de un selector del sistema).
 *
 * Nunca ante un error ni al presionar un botón común (doc 21, aprobado por Memo).
 *
 * Es un acompañamiento: no se espera y no falla nunca. En la web, o en un binario sin el plugin,
 * no hace nada.
 */
import { capacitorHaptics } from "./native";

export type Vibracion = "guardado" | "toque" | "seleccion";

export function vibrar(cual: Vibracion): void {
  try {
    const plugin = capacitorHaptics();
    if (!plugin) return;
    const pedido =
      cual === "guardado"
        ? plugin.notification({ type: "SUCCESS" })
        : cual === "seleccion"
          ? plugin
              .selectionStart()
              .then(() => plugin.selectionChanged())
              .then(() => plugin.selectionEnd())
          : plugin.impact({ style: "LIGHT" });
    pedido.catch(() => {});
  } catch {
    // Sin vibración, lo que la persona hizo sigue igual.
  }
}
