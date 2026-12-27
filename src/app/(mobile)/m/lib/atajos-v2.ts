/**
 * Atajos de teclado del shell v2 (doc 22, M6 · paso 16 · PR 4). Pocos y a la vista: la lista sale
 * con «?» y desde la paleta («Ver los atajos de teclado»), y cada botón con atajo lo declara en
 * `aria-keyshortcuts`. Ninguna función depende del teclado: todo se puede hacer tocando.
 */

export type AccionDeAtajo = "registrar" | "atajos";

/** Lo que hace falta saber de la tecla y de dónde está el foco. */
export interface TeclaPulsada {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  /** El foco está en un campo de texto (input, textarea, select o contenteditable). */
  escribiendo: boolean;
  /** Hay una hoja o un diálogo abierto encima de la pantalla. */
  conDialogo: boolean;
}

/**
 * Qué atajo de una sola tecla pide esta pulsación, o `null`. Mientras se escribe, con un diálogo
 * abierto o con ⌘, Ctrl o Alt, ninguna tecla suelta hace nada: «n» es una letra, no una orden.
 * (⌘K y Ctrl K los atiende la paleta, que sí funcionan con el foco en un campo).
 */
export function atajoDeTecla(t: TeclaPulsada): AccionDeAtajo | null {
  if (t.escribiendo || t.conDialogo || t.metaKey || t.ctrlKey || t.altKey) return null;
  if (t.key === "n" || t.key === "N") return "registrar";
  if (t.key === "?") return "atajos";
  return null;
}

/** El foco está donde se escribe: ahí las teclas sueltas son texto. */
export function estaEscribiendo(destino: EventTarget | null): boolean {
  if (!destino || typeof (destino as Element).closest !== "function") return false;
  const el = destino as HTMLElement;
  if (el.isContentEditable) return true;
  return (
    el.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']") !== null
  );
}

export interface Atajo {
  /** Las teclas, como se ven en el teclado. */
  teclas: string[];
  /** Lo que hace, en una frase corta. */
  accion: string;
}

/** La lista que se muestra. `mac` decide si la paleta se abre con ⌘K o con Ctrl K. */
export function listaDeAtajos(mac: boolean): Atajo[] {
  return [
    { teclas: mac ? ["⌘", "K"] : ["Ctrl", "K"], accion: "Buscar o ir a una pantalla" },
    { teclas: ["N"], accion: "Registrar un movimiento" },
    { teclas: ["?"], accion: "Ver estos atajos" },
    { teclas: ["Esc"], accion: "Cerrar la hoja o la paleta" },
  ];
}
