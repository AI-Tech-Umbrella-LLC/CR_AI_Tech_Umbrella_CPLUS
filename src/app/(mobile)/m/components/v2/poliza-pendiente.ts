import type { PolizaEscaneada } from "@/lib/ai/poliza-escaneada";

/**
 * La póliza que se leyó de una foto en Patrimonio · Protección y que el formulario de alta tiene
 * que mostrar al abrirse (la pantalla de siempre, en `?administrar=1&nueva=1`). Igual que el
 * recibo que va al Asesor: memoria del navegador y nada más, se usa una sola vez y nunca se
 * guarda en ningún lado ni viaja en la dirección.
 */
let pendiente: PolizaEscaneada | null = null;

export function dejarPolizaPendiente(p: PolizaEscaneada): void {
  pendiente = p;
}

/**
 * La póliza que quedó esperando, si hay. Se mira sin borrarla (el primer render puede repetirse);
 * quien la usó la olvida después con `olvidarPolizaPendiente`.
 */
export function verPolizaPendiente(): PolizaEscaneada | null {
  return pendiente;
}

export function olvidarPolizaPendiente(): void {
  pendiente = null;
}
