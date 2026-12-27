import "server-only";

import { after } from "next/server";

/**
 * Corre una tarea de avisos después de contestar: ni un cron ni la persona la esperan. Un fallo se
 * traga acá: los avisos nunca rompen a quien los pide.
 */
export function despuesDeContestar(tarea: () => Promise<void>): void {
  const correr = () => tarea().catch(() => {});
  try {
    after(correr);
  } catch {
    void correr(); // Fuera de una petición no hay `after()`.
  }
}
