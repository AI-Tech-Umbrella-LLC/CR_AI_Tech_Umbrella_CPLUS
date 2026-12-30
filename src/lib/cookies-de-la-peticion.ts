import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";

/**
 * Las cookies de la petición, leídas una sola vez por render.
 *
 * Los layouts programan trabajo con `after()`. Si la persona se va antes de que la página termine,
 * Next pasa TODA la petición a la fase «after» y desde ahí `cookies()` lanza, también en lo que
 * todavía se está leyendo o escribiendo. Así lo que falta usa las que ya se leyeron, y una escritura
 * de varios pasos (el aporte del mes) termina en vez de quedar por la mitad.
 *
 * En una acción o una ruta React no guarda nada: es `cookies()` tal cual. Fuera de una petición
 * lanza, como siempre.
 */
export const cookiesDeLaPeticion = cache(async () => cookies());
