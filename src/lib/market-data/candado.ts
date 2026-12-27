import "server-only";

/**
 * Candado para que dos corridas del mismo cron no se pisen. Vercel no lo garantiza: puede arrancar
 * una corrida con la anterior viva y, a veces, entregar la misma dos veces.
 *
 * `SET NX PX` en Upstash, compartido entre instancias. NO se libera al terminar: vence solo. Con un
 * vencimiento mayor que el `maxDuration` de la ruta y menor que el intervalo del cron, la corrida
 * siguiente lo encuentra libre, una entrega repetida no hace nada, y se ahorra el script de
 * liberación (Upstash cobra por comando).
 *
 * Sin Upstash, o si Upstash falla, el candado es de memoria (una instancia). Es a propósito: dos
 * corridas a la vez escriben lo mismo dos veces; no refrescar los precios es peor.
 */
import { upstashFromEnv } from "@/lib/cache/ttl-cache";
import { logger } from "@/lib/logger";

export interface RedisCandado {
  set(key: string, value: string, opts: { nx: true; px: number }): Promise<unknown>;
}

const enMemoria = new Map<string, number>();

export async function tomarCandado(
  nombre: string,
  venceMs: number,
  redis: RedisCandado | null = upstashFromEnv(),
  ahora: number = Date.now(),
): Promise<boolean> {
  if (redis) {
    try {
      return (await redis.set(`candado:${nombre}`, "1", { nx: true, px: venceMs })) === "OK";
    } catch (err) {
      logger.warn("candado: Upstash falló, se usa memoria", {
        nombre,
        message: err instanceof Error ? err.message : "?",
      });
    }
  }
  if ((enMemoria.get(nombre) ?? 0) > ahora) return false;
  enMemoria.set(nombre, ahora + venceMs);
  return true;
}
