/**
 * Vistas que en el shell v2 del teléfono tienen pantalla propia y en la navegación anterior no.
 *
 * «Fondos» es, en el modelo de navegación, un ancla dentro de Protección (`/m/proteccion#fondos`),
 * y la navegación anterior tiene que seguir llevando ahí. En el mockup es una vista de Planes con
 * su pantalla: `/m/fondos`. Se anota acá, y no en el modelo, para que nada cambie sin el shell v2.
 *
 * La clave es `<núcleo>:<vista>`.
 */
export const RUTA_SOLO_V2: Readonly<Record<string, string>> = {
  "planes:fondos": "/m/fondos",
  // El Asesor de siempre (`/m/asistente`) es una pantalla completa sin barra; el del mockup lleva
  // la barra y el botón de registrar, así que tiene su ruta dentro del shell.
  "asesor:chat": "/m/asesor",
};

/** El núcleo dueño de una ruta que solo existe en el shell v2; `null` si la ruta no es de estas. */
export function nucleoDeRutaSoloV2(ruta: string): string | null {
  const clave = Object.keys(RUTA_SOLO_V2).find((k) => RUTA_SOLO_V2[k] === ruta);
  return clave ? (clave.split(":")[0] ?? null) : null;
}
