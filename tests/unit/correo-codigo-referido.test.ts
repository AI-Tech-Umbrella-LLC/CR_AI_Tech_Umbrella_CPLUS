import type { User } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  tiers: true,
  plan: "ninguno",
  email: true,
  secret: "secreto-de-prueba" as string | undefined,
}));
const sendEmail = vi.hoisted(() => vi.fn(async (_: Record<string, unknown>) => ({ ok: true })));

vi.mock("@/lib/flags", () => ({ tiersV2Enabled: () => estado.tiers }));
vi.mock("@/lib/email/send", () => ({ isEmailConfigured: () => true, sendEmail }));
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({ UNSUBSCRIBE_SECRET: estado.secret }),
  getClientEnv: () => ({ NEXT_PUBLIC_APP_URL: "https://x.io" }),
}));
vi.mock("@/lib/notifications/preferences", async (original) => ({
  ...(await original<typeof import("@/lib/notifications/preferences")>()),
  getNotificationPrefs: async () => ({ email: estado.email, push: true, inApp: true }),
}));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({ rpc: async () => ({ data: estado.plan, error: null }) }),
}));

import { enviarCodigoReferido, htmlCodigoReferido } from "@/lib/referrals/correo-codigo";
import { verifyUnsubscribeToken } from "@/lib/notifications/unsubscribe-token";

const ALTA = "2026-12-27T07:00:00.000Z";
const ahora = Date.parse(ALTA) + 5_000;
const persona = (extra: Partial<User> = {}) =>
  ({
    id: "u1",
    email: "ana@x.io",
    created_at: ALTA,
    user_metadata: { full_name: "Ana Mora" },
    ...extra,
  }) as User;

describe("correo a quien se registra con un código", () => {
  beforeEach(() => {
    sendEmail.mockClear();
    Object.assign(estado, {
      tiers: true,
      plan: "ninguno",
      email: true,
      secret: "secreto-de-prueba",
    });
  });

  it("sale al registrarse, con el enlace a los planes y una baja que funciona", async () => {
    expect(await enviarCodigoReferido(persona(), ahora)).toEqual({ enviado: true });
    const m = sendEmail.mock.calls[0]![0] as {
      to: string;
      html: string;
      headers: Record<string, string>;
    };
    expect(m.to).toBe("ana@x.io");
    expect(m.html).toContain("Hola, Ana:");
    expect(m.html).toContain('href="https://x.io/empezar?reanudar=1"');
    const token = /token=([^"]+)"/.exec(m.html)![1]!;
    expect(verifyUnsubscribeToken(token, "secreto-de-prueba")).toEqual({
      userId: "u1",
      channel: "email",
    });
    expect(m.headers["List-Unsubscribe"]).toContain(token);
  });

  it.each([
    ["los planes nuevos están cerrados", { tiers: false }],
    ["ya tiene plan", { plan: "essplus" }],
    ["apagó los correos", { email: false }],
    ["la baja no funcionaría", { secret: undefined }],
  ])("no sale si %s", async (_n, cambio) => {
    Object.assign(estado, cambio);
    expect((await enviarCodigoReferido(persona(), ahora)).enviado).toBe(false);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("no sale a quien ya tenía cuenta y puso un código después", async () => {
    const r = await enviarCodigoReferido(persona(), Date.parse(ALTA) + 2 * 60 * 60 * 1000);
    expect(r).toEqual({ enviado: false, motivo: "cuenta anterior" });
  });

  it("sin nombre saluda igual, y el nombre va escapado", () => {
    const base = { urlPlanes: "https://x.io/p", urlBaja: "https://x.io/b" };
    expect(htmlCodigoReferido({ ...base, nombre: null }).html).toContain("Hola:");
    expect(htmlCodigoReferido({ ...base, nombre: "<b>" }).html).not.toContain("<b>");
  });
});
