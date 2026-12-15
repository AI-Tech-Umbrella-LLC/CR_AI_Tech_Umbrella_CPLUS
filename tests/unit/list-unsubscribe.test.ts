import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { env, setNotificationChannel } = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  setNotificationChannel: vi.fn(async () => undefined),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ getServerEnv: () => env }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/notifications/preferences", () => ({
  NOTIFICATION_CHANNELS: ["email", "push", "inApp"],
  setNotificationChannel,
}));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: () => ({}) }));

import { listUnsubscribeHeaders } from "@/lib/email/list-unsubscribe";
import { signUnsubscribeToken } from "@/lib/notifications/unsubscribe-token";
import { POST, GET } from "@/app/api/notifications/unsubscribe/route";
import { sendEmail } from "@/lib/email/send";

const SECRET = "secreto-de-prueba";
const UID = "11111111-1111-1111-1111-111111111111";
const ONE_CLICK = "List-Unsubscribe=One-Click";

function post(token: string, body = ONE_CLICK): Request {
  // Como lo manda Gmail: sin cookies, sin Origin, form-urlencoded.
  return new Request(`https://app.test/api/notifications/unsubscribe?token=${token}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
}

beforeEach(() => {
  for (const k of Object.keys(env)) delete env[k];
  setNotificationChannel.mockClear();
});

describe("listUnsubscribeHeaders", () => {
  it("arma List-Unsubscribe con la URL entre <> y el Post de un clic (RFC 8058)", () => {
    expect(
      listUnsubscribeHeaders("https://app.test/api/notifications/unsubscribe?token=a.b"),
    ).toEqual({
      "List-Unsubscribe": "<https://app.test/api/notifications/unsubscribe?token=a.b>",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  });
});

describe("POST /api/notifications/unsubscribe (one-click)", () => {
  it("token válido (form-urlencoded, como Gmail) → 200 texto plano y apaga SOLO el canal del token", async () => {
    env.UNSUBSCRIBE_SECRET = SECRET;
    const res = await POST(post(signUnsubscribeToken(UID, "email", SECRET)));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/plain/);
    expect(setNotificationChannel).toHaveBeenCalledTimes(1);
    expect(setNotificationChannel).toHaveBeenCalledWith(UID, "email", false, {
      db: {},
      userId: UID,
    });
  });

  it("token inválido o manipulado → 400 y no toca preferencias", async () => {
    env.UNSUBSCRIBE_SECRET = SECRET;
    const forjado = signUnsubscribeToken(UID, "email", "otro-secreto");
    for (const token of ["", "basura", forjado]) {
      const res = await POST(post(token));
      expect(res.status).toBe(400);
    }
    expect(setNotificationChannel).not.toHaveBeenCalled();
  });

  it("acepta el cuerpo como multipart/form-data", async () => {
    env.UNSUBSCRIBE_SECRET = SECRET;
    const form = new FormData();
    form.set("List-Unsubscribe", "One-Click");
    // Sin content-type explícito: Request lo pone con su boundary.
    const req = new Request(
      `https://app.test/api/notifications/unsubscribe?token=${signUnsubscribeToken(UID, "email", SECRET)}`,
      { method: "POST", body: form },
    );
    expect(req.headers.get("content-type")).toMatch(/^multipart\/form-data; boundary=/);
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(setNotificationChannel).toHaveBeenCalledTimes(1);
  });

  it("sin content-type de formulario cae al texto crudo", async () => {
    env.UNSUBSCRIBE_SECRET = SECRET;
    const req = new Request(
      `https://app.test/api/notifications/unsubscribe?token=${signUnsubscribeToken(UID, "email", SECRET)}`,
      { method: "POST", headers: { "content-type": "text/plain" }, body: ONE_CLICK },
    );
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(setNotificationChannel).toHaveBeenCalledTimes(1);
  });

  it("multipart sin el campo One-Click → 400", async () => {
    env.UNSUBSCRIBE_SECRET = SECRET;
    const form = new FormData();
    form.set("otra", "cosa");
    const req = new Request(
      `https://app.test/api/notifications/unsubscribe?token=${signUnsubscribeToken(UID, "email", SECRET)}`,
      { method: "POST", body: form },
    );
    expect((await POST(req)).status).toBe(400);
    expect(setNotificationChannel).not.toHaveBeenCalled();
  });

  it("cuerpo sin List-Unsubscribe=One-Click → 400", async () => {
    env.UNSUBSCRIBE_SECRET = SECRET;
    const res = await POST(post(signUnsubscribeToken(UID, "email", SECRET), "otra=cosa"));
    expect(res.status).toBe(400);
    expect(setNotificationChannel).not.toHaveBeenCalled();
  });

  it("sin UNSUBSCRIBE_SECRET → 503", async () => {
    const res = await POST(post(signUnsubscribeToken(UID, "email", SECRET)));
    expect(res.status).toBe(503);
    expect(setNotificationChannel).not.toHaveBeenCalled();
  });

  it("el GET sigue respondiendo HTML con la misma verificación", async () => {
    env.UNSUBSCRIBE_SECRET = SECRET;
    const ok = await GET(
      new Request(
        `https://app.test/api/notifications/unsubscribe?token=${signUnsubscribeToken(UID, "push", SECRET)}`,
      ),
    );
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toMatch(/^text\/html/);
    expect(setNotificationChannel).toHaveBeenCalledWith(UID, "push", false, {
      db: {},
      userId: UID,
    });
    const malo = await GET(new Request("https://app.test/api/notifications/unsubscribe?token=x"));
    expect(malo.status).toBe(400);
  });
});

describe("sendEmail → Resend", () => {
  const fetchMock = vi.fn(
    async (_url: string, _init?: RequestInit) => new Response("{}", { status: 200 }),
  );
  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
    env.RESEND_API_KEY = "re_prueba";
    env.EMAIL_FROM = "CARTERA+ <alertas@app.test>";
  });
  afterEach(() => vi.unstubAllGlobals());

  it("manda los headers en el body", async () => {
    const headers = listUnsubscribeHeaders("https://app.test/u?token=t");
    const res = await sendEmail({ to: "u@app.test", subject: "S", html: "<p>h</p>", headers });
    expect(res.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(JSON.parse(String(init?.body)).headers).toEqual(headers);
  });

  it("sin headers no agrega la clave", async () => {
    await sendEmail({ to: "u@app.test", subject: "S", html: "<p>h</p>" });
    const init = fetchMock.mock.calls[0]![1];
    expect(JSON.parse(String(init?.body))).not.toHaveProperty("headers");
  });
});
