/**
 * Cuándo se ofrece la invitación a los avisos push. Puro: el reloj y todo lo demás llegan por
 * parámetro.
 *
 * Nunca al abrir la app: solo después de guardar bien un gasto (lo decide quien llama). Se ofrece
 * si hay bandera y plugin, este teléfono todavía no avisa, el permiso no está negado y no se ofreció
 * antes. Tras un «Ahora no» puede volver a los 30 días, una sola vez más; al segundo, nunca más.
 * Cerrar la hoja cuenta como «Ahora no». Un «Sí, avisame» la cierra para siempre: lo que pase
 * después (el diálogo del sistema, un fallo) se ve y se cambia en Cuenta.
 *
 * No sale encima de otra hoja ni junto al aviso del ritmo: esa vez no se ofrece y no gasta el
 * intento.
 */

/**
 * El evento de `window` que emite RegistrarV2 al guardar bien un gasto. Allá va escrito tal cual,
 * en una línea, para no importar nada en ese archivo; una prueba comprueba que coinciden.
 */
export const EVENTO_GASTO_ANOTADO = "ca:gasto-anotado";

/** Dónde vive lo que ya se ofreció. Es de este teléfono, no de la cuenta. */
export const CLAVE_INVITACION = "ca.push-invitacion";

export const ESPERA_TRAS_AHORA_NO_MS = 30 * 24 * 60 * 60 * 1000;

export const INVITACION = {
  titulo: "¿Te avisamos en el teléfono?",
  texto:
    "Un recordatorio si un día no anotaste nada, y cada gasto que llegue del correo de tu banco, sin monto ni comercio.",
  si: "Sí, avisame",
  no: "Ahora no",
} as const;

/** Lo que ya pasó con la invitación en este teléfono. */
export type HistorialInvitacion = {
  /** Cuántas veces dijo «Ahora no» (o cerró la hoja). */
  noes: number;
  /** Cuándo fue el último «Ahora no», en ms. */
  ultimoNo: number | null;
  /** Dijo «Sí, avisame». */
  aceptada: boolean;
};

export const HISTORIAL_VACIO: HistorialInvitacion = { noes: 0, ultimoNo: null, aceptada: false };

export type Situacion = {
  bandera: boolean;
  plugin: boolean;
  telefono: "activo" | "apagado" | "denegado";
  historial: HistorialInvitacion;
  /** Hay otra hoja abierta en este momento. */
  otraHoja: boolean;
  /** El aviso del ritmo está a la vista. */
  avisoDelRitmo: boolean;
  ahora: number;
};

export function debeOfrecerse(s: Situacion): boolean {
  if (!s.bandera || !s.plugin) return false;
  if (s.telefono !== "apagado") return false;
  if (s.otraHoja || s.avisoDelRitmo) return false;
  const h = s.historial;
  if (h.aceptada) return false;
  if (h.noes === 0) return true;
  if (h.noes === 1) return h.ultimoNo !== null && s.ahora - h.ultimoNo >= ESPERA_TRAS_AHORA_NO_MS;
  return false;
}

export function trasAhoraNo(h: HistorialInvitacion, ahora: number): HistorialInvitacion {
  return { ...h, noes: h.noes + 1, ultimoNo: ahora };
}

export function trasSi(h: HistorialInvitacion): HistorialInvitacion {
  return { ...h, aceptada: true };
}

/** Lee lo guardado sin confiar en su forma: lo que no se entiende cuenta como nunca ofrecida. */
export function leerHistorial(crudo: string | null): HistorialInvitacion {
  if (!crudo) return HISTORIAL_VACIO;
  try {
    const v = JSON.parse(crudo) as Partial<Record<keyof HistorialInvitacion, unknown>> | null;
    const noes = typeof v?.noes === "number" && v.noes >= 0 ? Math.floor(v.noes) : 0;
    const ultimoNo = typeof v?.ultimoNo === "number" ? v.ultimoNo : null;
    return { noes, ultimoNo, aceptada: v?.aceptada === true };
  } catch {
    return HISTORIAL_VACIO;
  }
}
