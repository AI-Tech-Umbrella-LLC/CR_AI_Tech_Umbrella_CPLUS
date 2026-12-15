/**
 * GET /api/notifications/unsubscribe?token=… — baja pública de un canal por enlace.
 * POST (mismo token por query) — baja de un clic RFC 8058: Gmail/Yahoo la llaman
 * server-to-server (sin sesión, cookies ni Origin) con el cuerpo
 * `List-Unsubscribe=One-Click`. Responde texto plano.
 * Stateless: el token HMAC codifica {userId, channel}. Verifica firma y SOLO apaga
 * esa clave para ese userId (service-role). Sin sesión, sin PII en la URL. Token
 * inválido/manipulado → rechazo limpio. Si falta UNSUBSCRIBE_SECRET, degrada con
 * un error controlado (no crashea).
 */
import { getServerEnv } from "@/lib/env";
import { verifyUnsubscribeToken } from "@/lib/notifications/unsubscribe-token";
import { setNotificationChannel, type NotificationChannel } from "@/lib/notifications/preferences";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

const CHANNEL_LABEL: Record<NotificationChannel, string> = {
  email: "correos",
  push: "notificaciones push",
  inApp: "avisos en la app",
};

function page(title: string, message: string, status: number): Response {
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>${title} · CARTERA+</title>
<style>body{font-family:system-ui,sans-serif;background:#0f1115;color:#e8eaed;display:grid;place-items:center;min-height:100vh;margin:0}
.card{max-width:420px;padding:32px;background:#171a21;border:1px solid #262b36;border-radius:16px;text-align:center}
h1{font-size:18px;margin:0 0 10px}p{font-size:14px;line-height:1.55;color:#aab1bd;margin:0}</style>
</head><body><div class="card"><h1>${title}</h1><p>${message}</p></div></body></html>`;
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function text(body: string, status: number): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

type Baja =
  | { kind: "sin-secret" }
  | { kind: "token-invalido" }
  | { kind: "ok"; channel: NotificationChannel }
  | { kind: "error" };

/** Verifica el token del query y apaga SOLO ese canal para ese userId. Compartido por GET y POST. */
async function procesarBaja(req: Request): Promise<Baja> {
  const secret = getServerEnv().UNSUBSCRIBE_SECRET;
  // Degradación controlada: no se puede verificar sin secret.
  if (!secret) return { kind: "sin-secret" };

  const token = new URL(req.url).searchParams.get("token") ?? "";
  const payload = verifyUnsubscribeToken(token, secret);
  if (!payload) return { kind: "token-invalido" };

  try {
    const { createServiceRoleClient } = await import("@/lib/supabase/service-role");
    const db = createServiceRoleClient();
    // SOLO apaga el canal del token, para el userId del token. Nada más.
    await setNotificationChannel(payload.userId, payload.channel, false, {
      db,
      userId: payload.userId,
    });
    return { kind: "ok", channel: payload.channel };
  } catch (err) {
    logger.error("unsubscribe fallido", { message: err instanceof Error ? err.message : "?" });
    return { kind: "error" };
  }
}

export async function GET(req: Request): Promise<Response> {
  const r = await procesarBaja(req);
  switch (r.kind) {
    case "sin-secret":
      return page("No disponible", "La baja por enlace no está disponible ahora mismo.", 503);
    case "token-invalido":
      return page("Enlace inválido", "Este enlace de baja no es válido o expiró.", 400);
    case "ok":
      return page(
        "Listo, te diste de baja",
        `Ya no recibirás ${CHANNEL_LABEL[r.channel]}. Puedes reactivarlos cuando quieras desde Configuración.`,
        200,
      );
    case "error":
      return page("Algo salió mal", "No pudimos procesar tu baja. Intenta más tarde.", 500);
  }
}

/**
 * ¿El cuerpo trae `List-Unsubscribe=One-Click`? RFC 8058 admite
 * application/x-www-form-urlencoded y multipart/form-data: formData() lee los dos.
 * Si no se puede parsear como formulario (content-type ausente u otro), se busca
 * el par en el texto crudo. Se clona antes porque el cuerpo solo se lee una vez.
 */
async function esOneClick(req: Request): Promise<boolean> {
  const copia = req.clone();
  try {
    const form = await req.formData();
    return form.get("List-Unsubscribe") === "One-Click";
  } catch {
    const body = await copia.text().catch(() => "");
    return body.includes("List-Unsubscribe=One-Click");
  }
}

/** Baja de un clic (RFC 8058). El cuerpo debe traer `List-Unsubscribe=One-Click`. */
export async function POST(req: Request): Promise<Response> {
  if (!getServerEnv().UNSUBSCRIBE_SECRET) return text("Baja no disponible.", 503);
  if (!(await esOneClick(req))) {
    return text("Solicitud de baja inválida.", 400);
  }
  const r = await procesarBaja(req);
  switch (r.kind) {
    case "sin-secret":
      return text("Baja no disponible.", 503);
    case "token-invalido":
      return text("Token de baja inválido.", 400);
    case "ok":
      return text("Baja procesada.", 200);
    case "error":
      return text("No se pudo procesar la baja.", 500);
  }
}
