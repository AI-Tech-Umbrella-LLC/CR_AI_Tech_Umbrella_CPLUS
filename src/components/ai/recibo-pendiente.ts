/**
 * La foto de un recibo que se eligió en OTRA pantalla y que la conversación tiene que leer al
 * abrirse. En el teléfono, «Escanear recibo» está en la hoja de registrar (el mockup lo pone
 * ahí): la persona elige la foto, y la app la lleva al Asesor, que es quien la lee y propone el
 * movimiento con su tarjeta de siempre.
 *
 * Es memoria del navegador y nada más: vive lo que dura la navegación entre las dos pantallas,
 * se entrega una sola vez y nunca se guarda en ningún lado.
 */
let pendiente: File | null = null;

export function dejarReciboPendiente(foto: File): void {
  pendiente = foto;
}

/** La foto que quedó esperando, si hay; después de pedirla ya no está. */
export function tomarReciboPendiente(): File | null {
  const foto = pendiente;
  pendiente = null;
  return foto;
}
