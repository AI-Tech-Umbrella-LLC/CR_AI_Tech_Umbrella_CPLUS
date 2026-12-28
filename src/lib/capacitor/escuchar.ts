import type { HandleNativo, PluginListenerHandle } from "./native";

/*
 * Aparte de native.ts a propósito: native.ts entra en rutas web como /suscripcion, que están al
 * tope de peso, y esto solo lo usan los componentes de /m.
 */

/**
 * Registra un oyente en un plugin nativo y devuelve siempre una promesa del handle, también si el
 * puente lo da directo o si `addListener` lanza. El 28-dic, el build 1.0.1 (4) trajo el plugin de
 * accesibilidad y `.addListener(...).then` tumbó /m entera («Algo salió mal») al abrir la app.
 */
export function escucharNativo(alta: () => HandleNativo): Promise<PluginListenerHandle> {
  return new Promise((resolver) => resolver(alta()));
}
