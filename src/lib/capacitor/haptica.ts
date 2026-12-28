/**
 * Las vibraciones cortas de la app, con un solo vocabulario: qué se siente se decide acá y no en
 * cada pantalla.
 *  · "guardado": algo quedó guardado.
 *  · "toque": la app recibió una respuesta (impacto medio).
 *  · "seleccion": se eligió una opción o se cruzó un umbral (impacto suave).
 *
 * Intensidad: Memo probó en su iPhone (28-dic) que el tic de selector del sistema casi no se
 * sentía. Por eso «seleccion» pasa a un impacto suave y «toque» a uno medio.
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
        : plugin.impact({ style: cual === "seleccion" ? "LIGHT" : "MEDIUM" });
    pedido.catch(() => {});
  } catch {
    // Sin vibración, lo que la persona hizo sigue igual.
  }
}
