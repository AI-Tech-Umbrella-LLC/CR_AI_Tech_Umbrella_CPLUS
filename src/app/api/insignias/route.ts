/** GET /api/insignias — las insignias de la barra de núcleos de `/m`. La barra las pide sola. */
import { responderLecturaPropia } from "@/lib/lectura-propia-ruta";

export const runtime = "nodejs";

export function GET(req: Request) {
  return responderLecturaPropia(req, "insignias", async () => {
    const { leerInsignias } = await import("@/app/(mobile)/m/lib/insignias-datos");
    return leerInsignias();
  });
}
