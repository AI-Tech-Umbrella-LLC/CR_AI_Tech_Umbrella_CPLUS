/**
 * Cuenta de `/m` v2 — todo lo que la pantalla escribe. Puro: los componentes (`cuenta-v2.tsx` y
 * `cuenta-ajustes-v2.tsx`) no deciden un texto ni un color.
 *
 * La pantalla es la del mockup `Cuenta.dc.html`: quién es y qué plan tiene, las preferencias
 * (moneda, apariencia, reducir movimiento), la seguridad (pedir la biometría al abrir, ocultar
 * los montos al abrir, avisos), y exportar los datos y cerrar sesión.
 *
 * Nada se decide de nuevo: el nombre, el plan y los avisos son los de la cuenta
 * (`getAccountInfo`); el período, el del detalle de la suscripción.
 */

/** Cómo se nombra cada moneda en la fila y en su elección: en plural y con su símbolo. */
const NOMBRE_DE_MONEDA: Record<string, string> = {
  CRC: "Colones",
  USD: "Dólares",
  EUR: "Euros",
  MXN: "Pesos mexicanos",
  COP: "Pesos colombianos",
  GBP: "Libras",
};

/** «Colones (₡)»; una moneda que no está en la lista se nombra por su código. */
export function monedaALaVista(codigo: string, simbolo: string): string {
  const nombre = NOMBRE_DE_MONEDA[codigo] ?? codigo;
  return simbolo && simbolo !== codigo ? `${nombre} (${simbolo})` : nombre;
}

export type Apariencia = "system" | "light" | "dark";

/** Las tres apariencias, con «Según el sistema» primero: es la del mockup y la que trae la app. */
export const APARIENCIAS: readonly { id: Apariencia; nombre: string }[] = [
  { id: "system", nombre: "Según el sistema" },
  { id: "light", nombre: "Claro" },
  { id: "dark", nombre: "Oscuro" },
];

/** Sin valor mientras no se leyó la preferencia: la fila no nombra una opción que no es. */
export function aparienciaALaVista(modo: Apariencia | null): string | undefined {
  return APARIENCIAS.find((a) => a.id === modo)?.nombre;
}

/** Los avisos que la persona puede prender y apagar, con lo que hace cada uno. */
export const AVISOS: readonly { id: "inApp" | "email"; nombre: string; nota: string }[] = [
  { id: "inApp", nombre: "En la app", nota: "Lo que notamos en tu mes, en la campana." },
  { id: "email", nombre: "Por correo", nota: "El resumen de la semana." },
];

/**
 * La fila de los avisos push de ESTE teléfono. No es una preferencia de la cuenta: se prende y se
 * apaga acá, y solo se ve en la app que trae el plugin, con su bandera prendida.
 */
export const AVISO_DEL_TELEFONO = {
  nombre: "En este teléfono",
  nota: "Recordatorios y gastos de tu banco.",
} as const;

/**
 * «2 activos», «1 activo», «Apagados». `telefono` es la fila de este teléfono: `undefined` cuando
 * no se ve, y entonces no cuenta. `gastoNuevo` cuenta solo si este teléfono avisa.
 */
export function avisosALaVista(prendidos: Record<string, boolean>, telefono?: boolean): string {
  const n =
    AVISOS.filter((a) => prendidos[a.id] === true).length +
    (telefono === true ? 1 : 0) +
    (telefono === true && prendidos.gastoNuevo === true && prendidos.push !== false ? 1 : 0);
  return n === 0 ? "Apagados" : `${n} ${n === 1 ? "activo" : "activos"}`;
}

/**
 * Cómo se llama la biometría del teléfono en la fila: el mockup dice «Face ID» porque dibuja un
 * iPhone; en Android se pide la huella.
 */
export function rotuloDeBiometria(plataforma: "ios" | "android" | null): string {
  return plataforma === "android" ? "Pedir la huella al abrir" : "Pedir Face ID al abrir";
}

export type CuentaV2 = {
  /** La inicial del círculo. */
  inicial: string;
  /** «Ana Rojas»; sin nombre, el correo; sin nada, «Tu cuenta». */
  nombre: string;
  /** «Plan Max+ · mensual», «Plan Pro+ · de tu hogar», «Sin plan». */
  plan: string;
  chip: { texto: string; tono: "pos" | "warn" | "neu" };
  /** «Cancelaste tu plan: lo conservás hasta el …»; `null` si no canceló. */
  cancelacion: string | null;
  /** «Colones (₡)». */
  moneda: string;
  /** «2 activos». */
  avisos: string;
};

export type EntradaDeCuenta = {
  nombre: string | null;
  correo: string | null;
  /** Si tiene un plan pago con el que usa la app (propio o heredado). */
  conPlan: boolean;
  /** «Max+», «Pro+»… como lo nombra la app. */
  nombreDelPlan: string;
  /** El plan viene del hogar y no de una suscripción propia. */
  heredado: boolean;
  /** El período de la suscripción propia; `null` si hereda, no paga o no se pudo leer. */
  periodo: "mensual" | "anual" | null;
  /** La suscripción propia no se renueva: termina al vencer lo pagado. */
  termina: boolean;
  /** Si `termina`, la frase que lo cuenta (`textoDeCancelacion`), con su fecha. */
  cancelacion: string | null;
  moneda: { codigo: string; simbolo: string };
  avisos: Record<string, boolean>;
};

export function cuentaV2(e: EntradaDeCuenta): CuentaV2 {
  const nombre = e.nombre?.trim() || e.correo?.trim() || "Tu cuenta";
  const inicial = (e.nombre?.trim() || e.correo?.trim() || "").charAt(0).toUpperCase() || "C";

  let plan = "Sin plan";
  let chip: CuentaV2["chip"] = { texto: "Sin plan", tono: "neu" };
  let cancelacion: string | null = null;
  if (e.conPlan) {
    const detalle = e.heredado ? "de tu hogar" : e.periodo;
    plan = `Plan ${e.nombreDelPlan}${detalle ? ` · ${detalle}` : ""}`;
    const termina = !e.heredado && e.termina;
    chip = termina ? { texto: "No se renueva", tono: "warn" } : { texto: "Activo", tono: "pos" };
    if (termina) cancelacion = e.cancelacion;
  }

  return {
    inicial,
    nombre,
    plan,
    chip,
    cancelacion,
    moneda: monedaALaVista(e.moneda.codigo, e.moneda.simbolo),
    avisos: avisosALaVista(e.avisos),
  };
}

// ── Las preferencias que viven en el teléfono ─────────────────────────────────────────────────
//
// «Reducir movimiento» y «Ocultar montos al abrir» no son de la cuenta: son de ESTE teléfono (no
// tiene sentido que apagar las animaciones acá las apague en la computadora). Se guardan en el
// navegador, y un guion mínimo las aplica antes de pintar para que no haya un parpadeo.

export const PREFERENCIA = {
  /** `"1"` si la persona pidió menos movimiento. */
  reducirMovimiento: "ca.reducir-movimiento",
  /** `"1"` si la persona pidió superficies sólidas en vez de vidrio. */
  reducirTransparencia: "ca.reducir-transparencia",
  /** `"1"` si la persona pidió abrir con los montos ocultos. */
  ocultarMontos: "ca.ocultar-montos-al-abrir",
  /** De la sesión: `"1"` si en esta apertura ya eligió verlos. */
  montosALaVista: "ca.montos-a-la-vista",
  /** `"1"` si la persona apagó las insignias de la barra (doc 22, riesgo de las insignias). */
  sinInsignias: "ca.sin-insignias",
} as const;

/** Los atributos de `<html>` con los que la hoja de estilos se entera. */
export const ATRIBUTO = {
  reducirMovimiento: "data-reducir-movimiento",
  montosOcultos: "data-montos-ocultos",
  /** El ajuste de la app. */
  reducirTransparencia: "data-reducir-transparencia",
  /**
   * La preferencia del sistema en el iPhone, que trae el puente nativo: WebKit no soporta
   * `prefers-reduced-transparency`, así que sin esto la media query nunca llega a iOS.
   */
  sistemaSinTransparencia: "data-sistema-sin-transparencia",
  /** La barra no cuenta ni pide las insignias. */
  sinInsignias: "data-sin-insignias",
} as const;

/**
 * El guion que corre antes de pintar. Cada preferencia en su propio `try`: que una falle (un
 * navegador sin almacenamiento) no arrastra a la otra, y ninguna deja la página sin pintar.
 */
export const GUION_DE_PREFERENCIAS = `(function(){var h=document.documentElement;
try{if(localStorage.getItem(${JSON.stringify(PREFERENCIA.reducirMovimiento)})==="1")h.setAttribute(${JSON.stringify(ATRIBUTO.reducirMovimiento)},"");}catch(e){}
try{if(localStorage.getItem(${JSON.stringify(PREFERENCIA.reducirTransparencia)})==="1")h.setAttribute(${JSON.stringify(ATRIBUTO.reducirTransparencia)},"");}catch(e){}
try{if(localStorage.getItem(${JSON.stringify(PREFERENCIA.sinInsignias)})==="1")h.setAttribute(${JSON.stringify(ATRIBUTO.sinInsignias)},"");}catch(e){}
try{if(localStorage.getItem(${JSON.stringify(PREFERENCIA.ocultarMontos)})==="1"&&sessionStorage.getItem(${JSON.stringify(PREFERENCIA.montosALaVista)})!=="1")h.setAttribute(${JSON.stringify(ATRIBUTO.montosOcultos)},"");}catch(e){}
})();`;
