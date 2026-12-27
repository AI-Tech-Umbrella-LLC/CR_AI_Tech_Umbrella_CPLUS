/**
 * Con el shell v2 encendido, qué cabecera trae la pantalla que se está cargando y si monta el
 * botón de crear. Lo pregunta el esqueleto, para reservar lo mismo que va a llegar.
 *
 * No se adivina: la ruta ya es la de destino cuando el esqueleto se pinta. Lo que no está acá es
 * una pantalla v2, que es el caso de todos los núcleos. `tests/unit/esqueleto-segun-ruta.test.tsx`
 * recorre las páginas de `(app)` y exige que las listas digan la verdad.
 */

/** Pantallas que solo existen con la cabecera anterior (chat, campana y menú). Con sus hijas. */
export const SIEMPRE_ANTERIOR = ["/m/configurar", "/m/perfil/plan"];

/** De las que se abren con `?administrar=1`, las que montan su propio botón de crear. */
export const ADMINISTRAR_CON_MAS = [
  "/m/deudas",
  "/m/gastos",
  "/m/ingresos",
  "/m/inversiones",
  "/m/metas",
  "/m/patrimonio",
  "/m/proteccion",
  "/m/transacciones",
];

export type FormaDelEsqueleto = {
  /** La cabecera anterior (`MobileHeader`) o la de las pantallas v2. */
  cabecera: "anterior" | "v2";
  /** ¿La pantalla monta el «+»? Si sí, la barra de abajo le guarda el lugar desde ya. */
  mas: boolean;
};

export function formaDelEsqueleto(
  pathname: string,
  params: { get(nombre: string): string | null } | null,
): FormaDelEsqueleto {
  if (SIEMPRE_ANTERIOR.some((r) => pathname === r || pathname.startsWith(`${r}/`)))
    return { cabecera: "anterior", mas: false };
  if (params?.get("administrar"))
    return { cabecera: "anterior", mas: ADMINISTRAR_CON_MAS.includes(pathname) };
  return { cabecera: "v2", mas: true };
}
