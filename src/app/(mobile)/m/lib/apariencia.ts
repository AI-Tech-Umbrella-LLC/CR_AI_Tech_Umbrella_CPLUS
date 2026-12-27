import { THEME_KEY, resolveTheme, type ThemeMode } from "@/components/layout/theme-provider";

/**
 * La apariencia de `/m`: «Sistema», «Claro» u «Oscuro».
 *
 * «Sistema» no es un tema: es la instrucción de seguir al teléfono. La preferencia vive en
 * localStorage y el tema que se ve, en `data-theme` de `<html>`, que fija el script de arranque del
 * layout raíz antes de pintar. Todo lo demás pasa por acá, y nada escribe `data-theme` sin haber
 * leído antes la preferencia: suponer «Sistema» mientras se leía dejaba la app en el tema del
 * teléfono al entrar al perfil.
 */

const OSCURO = "(prefers-color-scheme: dark)";

/** Lo elegido cuando el teléfono no deja guardar: vale hasta cerrar la app. */
let sinGuardar: ThemeMode | null = null;
const oyentes = new Set<() => void>();

/** Lo que la persona eligió. Sin elección, `/m` sigue al teléfono, como el script de arranque. */
export function leerApariencia(): ThemeMode {
  if (sinGuardar) return sinGuardar;
  try {
    const guardada = localStorage.getItem(THEME_KEY);
    if (guardada === "light" || guardada === "dark") return guardada;
  } catch {
    /* almacenamiento no disponible */
  }
  return "system";
}

function pintar(modo: ThemeMode) {
  const html = document.documentElement;
  const tema = resolveTheme(modo);
  // Solo si cambia: la barra de estado del teléfono observa este atributo.
  if (html.getAttribute("data-theme") !== tema) html.setAttribute("data-theme", tema);
}

export function elegirApariencia(modo: ThemeMode) {
  try {
    localStorage.setItem(THEME_KEY, modo);
    sinGuardar = null;
  } catch {
    sinGuardar = modo;
  }
  pintar(modo);
  oyentes.forEach((avisar) => avisar());
}

export function alCambiarApariencia(avisar: () => void): () => void {
  oyentes.add(avisar);
  return () => oyentes.delete(avisar);
}

/**
 * Sigue al teléfono mientras la preferencia sea «Sistema». La relee en cada aviso, así que una
 * elección fija nunca se pisa.
 *
 * Con la página oculta no cambia nada: iOS prepara la imagen del selector de apps con la app en
 * segundo plano, y un cambio pasajero de apariencia no tiene que llegar a la pantalla. Al volver se
 * pone al día con lo que diga el teléfono en ese momento.
 */
export function seguirAlTelefono(): () => void {
  const telefono = window.matchMedia(OSCURO);
  const alDia = () => {
    if (document.visibilityState === "hidden") return;
    if (leerApariencia() === "system") pintar("system");
  };
  alDia();
  telefono.addEventListener("change", alDia);
  document.addEventListener("visibilitychange", alDia);
  return () => {
    telefono.removeEventListener("change", alDia);
    document.removeEventListener("visibilitychange", alDia);
  };
}
