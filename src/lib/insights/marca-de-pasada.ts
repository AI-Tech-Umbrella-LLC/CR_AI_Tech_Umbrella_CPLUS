import "server-only";

/**
 * «Ya corrí y no hubo nada que escribir.»
 *
 * La frescura de los avisos sale de las filas de `user_insights` (`getInsightsFreshness`). Una
 * pasada que no escribe ninguna —no hay nada que avisar, o la persona ya descartó lo que hay— no
 * dejaba rastro, y los detectores volvían a correr enteros en cada visita. Esa pasada, y solo esa, se
 * anota acá: una cuenta con avisos sigue midiéndose por sus filas.
 *
 * Va en el almacén compartido de siempre (`TtlCache`: memoria + Upstash). Es una optimización, no un
 * dato: si se pierde o falla, los detectores corren de más, que es lo que pasaba antes.
 */
import { TtlCache } from "@/lib/cache/ttl-cache";
import { now } from "@/lib/time/clock";

/**
 * Cuánto vale la marca. Más corto que las 12 h de una cuenta con avisos a propósito: hasta ahora
 * estas cuentas veían un aviso nuevo en la visita siguiente a cargar el dato que lo causa, y con 12 h
 * lo verían al otro día. Una hora ya evita repetir la pasada en cada pantalla.
 */
const VALE_MS = 60 * 60 * 1000;

/** Lo más que una visita espera al almacén. Upstash caído reintenta durante segundos. */
const ESPERA_MS = 300;

const g = globalThis as unknown as { __caMarcaDePasada?: TtlCache };
const marcas = () => (g.__caMarcaDePasada ??= new TtlCache("avisos-pasada", 5000));

/** `p`, o `null` si falla o tarda más de `ESPERA_MS`. */
async function conTope<T>(p: Promise<T>): Promise<T | null> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<null>((listo) => {
        reloj = setTimeout(() => listo(null), ESPERA_MS);
      }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(reloj);
  }
}

/** ¿Hubo hace poco una pasada sin nada que escribir? Ante cualquier duda, `false`: se recalcula. */
export async function huboPasadaVacia(userId: string): Promise<boolean> {
  // `getOrFetch` y no `get`: `get` no espera a Upstash, y una instancia nueva nunca vería la marca.
  const cuando = await conTope(
    marcas().getOrFetch<number | null>(userId, VALE_MS / 1000, async () => null),
  );
  if (typeof cuando !== "number") return false;
  // La edad se mide con el reloj de la app (el simulador lo mueve). Una marca del futuro no vale.
  const edad = now().getTime() - cuando;
  return edad >= 0 && edad < VALE_MS;
}

export async function anotarPasadaVacia(userId: string): Promise<void> {
  marcas().set(userId, now().getTime(), VALE_MS / 1000);
  // Se espera la escritura: terminada la respuesta, Vercel puede cortarla.
  await conTope(marcas().whenIdle());
}
