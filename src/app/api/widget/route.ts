/** GET /api/widget — la foto para los widgets del teléfono. La pide la app nativa al abrir. */
import { responderLecturaPropia } from "@/lib/lectura-propia-ruta";

export const runtime = "nodejs";

export function GET(req: Request) {
  return responderLecturaPropia(req, "widget", async () => {
    const { leerFotoDelWidget } =
      await import("@/modules/rich-life/services/widget-snapshot-service");
    return leerFotoDelWidget();
  });
}
