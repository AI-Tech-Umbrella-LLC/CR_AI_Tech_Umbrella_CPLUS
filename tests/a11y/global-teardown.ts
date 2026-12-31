import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import type { FullConfig } from "@playwright/test";

/** La escribe `scripts/qa/start-frozen.mjs`. */
const REGISTRO_DEL_SERVIDOR = "/tmp/qa-servidor.log";

/** Deja el registro del servidor junto a la evidencia, que es lo que CI sube cuando algo falla. */
export default async function globalTeardown(config: FullConfig): Promise<void> {
  const destino = config.projects[0]?.outputDir;
  if (!destino) return;
  try {
    await mkdir(destino, { recursive: true });
    await copyFile(REGISTRO_DEL_SERVIDOR, path.join(destino, "servidor.log"));
  } catch {
    // Sin registro (el servidor se levantó de otra forma) no hay nada que copiar.
  }
}
