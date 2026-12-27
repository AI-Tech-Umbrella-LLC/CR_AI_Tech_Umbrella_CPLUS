/**
 * El permiso para mandar datos de una persona a la IA de Google (Gemini). Puro: lo usan el
 * servidor, el navegador y las pruebas.
 *
 * Es OTRA cosa que aceptar los Términos (`LEGAL_VERSION`): aquello se acepta al crear la cuenta;
 * esto se pide aparte, antes del primer envío, y se puede retirar (App Store 5.1.2(i)).
 */
import { formateadorFecha } from "@/lib/format";

/**
 * Versión de lo que dice la pantalla del permiso. Subila SOLO cuando cambie qué se manda, a quién o
 * para qué: quien había permitido la anterior vuelve a decidir, porque permitió otra cosa.
 * `tests/unit/permiso-ia-candado.test.ts` recuerda cuándo toca.
 */
export const PERMISO_IA_VERSION = "2026-12-27";

/** Lo que la persona puede decidir. Cada decisión es una fila; la última manda. */
export const DECISIONES_IA = ["permitido", "rechazado", "retirado"] as const;
export type DecisionIA = (typeof DECISIONES_IA)[number];

/**
 *  - `permitido`: se puede mandar.
 *  - `apagado`: dijo «Ahora no» o lo retiró. No se le vuelve a preguntar solo.
 *  - `sin_decidir`: nunca se le preguntó, o permitió una versión anterior.
 *  - `desconocido`: no se pudo leer (base caída, tabla sin crear). Para el candado es un no.
 */
export type EstadoPermisoIA = "permitido" | "apagado" | "sin_decidir" | "desconocido";

export type PermisoIA = {
  estado: EstadoPermisoIA;
  /** Cuándo se tomó la decisión vigente (ISO); null si no hay. */
  desde: string | null;
};

export type FilaPermisoIA = { decision: string; version: string; created_at: string };

/** Del último registro de la persona a su estado de hoy. */
export function permisoDeFila(fila: FilaPermisoIA | null | undefined): PermisoIA {
  if (!fila) return { estado: "sin_decidir", desde: null };
  if (fila.decision !== "permitido") return { estado: "apagado", desde: fila.created_at };
  if (fila.version !== PERMISO_IA_VERSION) return { estado: "sin_decidir", desde: null };
  return { estado: "permitido", desde: fila.created_at };
}

const NOTA_APAGADO = "Apagado: desde tu cuenta no se manda nada a la IA.";
/** El permiso es de cada quien, pero las finanzas del hogar son comunes: hay que decirlo. */
export const NOTA_DEL_HOGAR =
  "Si otra persona de tu hogar usa el Asesor, sus consultas incluyen las finanzas de todo el hogar, también las tuyas aunque no la permitas.";

/** Lo que dice la fila del interruptor. `zona` es la del perfil: la fecha es la que vivió la persona. */
export function notaDelPermiso(
  permiso: PermisoIA,
  { zona, enHogar = false }: { zona?: string | null; enHogar?: boolean } = {},
): string {
  if (permiso.estado === "desconocido")
    return "No pudimos leer tu permiso. Mientras tanto no se manda nada.";
  if (permiso.estado !== "permitido")
    return enHogar ? `${NOTA_APAGADO} ${NOTA_DEL_HOGAR}` : NOTA_APAGADO;
  if (!permiso.desde) return "Permitido.";
  const fecha = formateadorFecha({
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: zona ?? "America/Costa_Rica",
  }).format(new Date(permiso.desde));
  return `Lo permitiste el ${fecha}.`;
}
