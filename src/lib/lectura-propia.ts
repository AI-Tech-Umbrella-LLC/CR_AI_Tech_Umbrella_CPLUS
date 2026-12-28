/**
 * Lo que una pantalla pide sola, después de pintarse, va por GET a una ruta propia y no por una
 * acción de servidor. Next pone las acciones en la misma cola que la navegación: con una en vuelo,
 * tocar algo no respondía hasta que volvía, y salir de la pantalla dejaba marcado el núcleo anterior.
 *
 * La cabecera la exige la ruta (`lectura-propia-ruta.ts`). Lo importa la web entera: sin nada de más.
 */
export const CABECERA_PROPIA = "x-cartera";

/**
 * Pide una ruta propia. `null` si contestó que no (sesión vencida, error): quien llama se queda sin
 * ese dato y la pantalla sigue. Sin red, o si lo que llegó no es JSON, rechaza. El «no»
 * también se lee: sin eso el navegador deja el pedido abierto.
 */
export const leerPropio = <T>(ruta: string): Promise<T | null> =>
  fetch(ruta, { headers: { [CABECERA_PROPIA]: "1" } }).then((r) =>
    r.json().then((j) => (r.ok ? j : null)),
  );
