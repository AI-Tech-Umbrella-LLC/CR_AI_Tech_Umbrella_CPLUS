/**
 * GET /api/ritmo — el estado del ritmo del mes, para el aviso de la web y de `/m`.
 * `?desde=m|web` cuando se consulta porque la persona volvió a la app.
 */
import { responderLecturaPropia } from "@/lib/lectura-propia-ruta";

export const runtime = "nodejs";

export function GET(req: Request) {
  return responderLecturaPropia(req, "ritmo", async (user) => {
    const { leerEstadoDelRitmo } = await import("@/lib/rhythm/estado-del-aviso");
    return leerEstadoDelRitmo(user.id, new URL(req.url).searchParams.get("desde"));
  });
}
