/**
 * Cuenta por secciones (Experience 2.0, M6 · paso 16 · PR 5; doc 22, H-9). Memo aprobó el 30-dic
 * las ocho secciones, sus nombres y su orden, y que cada ajuste viva en una sola de ellas.
 *
 * Es la fuente única: la entrada de Cuenta las lista, cada una es una pantalla en
 * `/m/perfil/<id>` y en el escritorio son las pestañas de la izquierda.
 */

export const SECCIONES_DE_CUENTA = [
  {
    id: "general",
    nombre: "General",
    resumen: "Moneda principal y zona horaria",
  },
  {
    id: "avisos",
    nombre: "Avisos",
    resumen: "En la app, por correo y en este teléfono",
  },
  {
    id: "correo-y-wallet",
    nombre: "Correo y Wallet",
    resumen: "Correos del banco y Apple Wallet",
  },
  {
    id: "apariencia",
    nombre: "Apariencia y accesibilidad",
    resumen: "Tema, movimiento, transparencia, montos e insignias",
  },
  {
    id: "seguridad",
    nombre: "Seguridad y privacidad",
    resumen: "Candado, contraseña, tus datos y borrar",
  },
  {
    id: "plan-y-hogar",
    nombre: "Plan y hogar",
    resumen: "Tu plan, los miembros y las invitaciones",
  },
  {
    id: "perfil-e-ia",
    nombre: "Perfil financiero e IA",
    resumen: "Tu ADN financiero, la IA y lo que recuerda",
  },
  {
    id: "ayuda-y-legal",
    nombre: "Ayuda y legal",
    resumen: "Privacidad, términos y la versión de la app",
  },
] as const;

export type SeccionDeCuenta = (typeof SECCIONES_DE_CUENTA)[number];
export type IdDeSeccion = SeccionDeCuenta["id"];

/** La ruta de una sección. */
export function rutaDeSeccion(id: IdDeSeccion): string {
  return `/m/perfil/${id}`;
}

/** La sección con ese id, o null si no existe (la ruta da 404). */
export function seccionDeCuenta(id: string): SeccionDeCuenta | null {
  return SECCIONES_DE_CUENTA.find((s) => s.id === id) ?? null;
}
