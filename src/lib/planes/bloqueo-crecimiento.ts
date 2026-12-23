/**
 * Textos de la pantalla de bloqueo de Crecimiento, uno por panel. Los ve quien tiene un plan
 * sin la feature `crecimiento` (Essential y Essential+) al entrar a uno de estos paneles.
 *
 * Puro y client-safe: solo datos. Voz: voseo, en web y en móvil (CLAUDE.md: nunca sumar «tú»).
 */

export type PanelCrecimiento = "inversiones" | "defensa" | "patrimonio" | "libertad";

export type BloqueoCrecimiento = {
  /** El nombre del panel, como aparece en la navegación. */
  nombre: string;
  /** Una línea: para qué sirve. */
  para: string;
  beneficios: readonly [string, string, string];
};

export const BLOQUEO_CRECIMIENTO: Record<PanelCrecimiento, BloqueoCrecimiento> = {
  inversiones: {
    nombre: "Portafolio de inversiones",
    para: "Seguí tus inversiones a precio de mercado y mirá cuánto te rinden.",
    beneficios: [
      "El valor de tu portafolio con precios del mercado",
      "Rendimiento, dividendos y aportes mensuales en un solo lugar",
      "Revisión de tus inversiones con My Agent C+",
    ],
  },
  defensa: {
    nombre: "Defensa Patrimonial",
    para: "Protegé lo que construiste ante un imprevisto.",
    beneficios: [
      "Tus pólizas en un solo lugar, con lo que cubren y lo que cuestan",
      "Qué tan protegido está tu patrimonio ante un imprevisto",
      "Revisión de tus seguros con My Agent C+",
    ],
  },
  patrimonio: {
    nombre: "Patrimonio",
    para: "Mirá tu patrimonio completo y cómo crece mes a mes.",
    beneficios: [
      "Tu patrimonio neto: lo que tenés menos lo que debés",
      "Cómo evoluciona mes a mes",
      "Tu Número de Libertad y cuánto te falta para alcanzarlo",
    ],
  },
  libertad: {
    nombre: "Libertad financiera",
    para: "Mirá cuánto te falta para vivir de tu capital.",
    beneficios: [
      "Tu Número de Libertad y cuánto te falta para alcanzarlo",
      "Los tres hitos: Seguridad, Independencia y Libertad",
      "El estilo de vida que tu capital ya sostiene",
    ],
  },
};

/**
 * Lo que se ve en las puertas a Crecimiento que quedan FUERA del panel (D5): el formulario de
 * Ahorro cuando se elige un seguro, el «+» de `/m`, la configuración inicial. Una línea, sin
 * nombrar dónde se paga (Apple 3.1.1); el enlace lleva al panel bloqueado, que ya sabe qué
 * botón mostrar según quién paga.
 */
export const AVISO_PUERTA_CRECIMIENTO = {
  seguro:
    "Los seguros se registran en Defensa Patrimonial, que viene con el plan Pro. Los fondos de emergencia y de paz sí están en tu plan.",
  inversion: "Los aportes a inversiones vienen con el plan Pro, junto con tu portafolio.",
  prima: "El pago de primas de seguros viene con el plan Pro, junto con Defensa Patrimonial.",
  configuracion:
    "Inversiones, seguros y estilo de vida vienen con el plan Pro. Tu configuración está completa sin ellos.",
  enlace: "Ver qué incluye",
  etiquetaPro: "plan Pro",
} as const;
