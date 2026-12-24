/**
 * Registrar y olvidar el teléfono: lo inválido y lo que llega sin sesión no toca la base, y nada
 * lanza.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";

const getUser = vi.fn(async (): Promise<{ id: string } | null> => ({ id: "persona-1" }));
vi.mock("@/lib/auth/session", () => ({ getUser: () => getUser() }));

const createServiceRoleClient = vi.fn();
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => createServiceRoleClient(),
}));

const warn = vi.hoisted(() => vi.fn());
vi.mock("@/lib/logger", () => ({ logger: { warn, error: vi.fn(), info: vi.fn() } }));

import { olvidarDispositivoAction, registrarDispositivoAction } from "@/lib/push/actions";

const TOKEN = "ab".repeat(32);
type Entrada = Parameters<typeof registrarDispositivoAction>[0];

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ id: "persona-1" });
  createServiceRoleClient.mockImplementation(() => {
    throw new Error("base caída");
  });
});

const tokensMalos: [string, unknown][] = [
  ["corto", "a".repeat(31)],
  ["largo", "a".repeat(2049)],
  ["con espacio", `${"a".repeat(32)} b`],
  ["con salto de línea", `${TOKEN}\n`],
  ["no es texto", 12345],
  ["ausente", undefined],
];

describe("sin tocar la base", () => {
  it("sin sesión", async () => {
    getUser.mockResolvedValue(null);
    await expect(registrarDispositivoAction({ plataforma: "ios", token: TOKEN })).resolves.toEqual({
      ok: false,
    });
    await expect(olvidarDispositivoAction(TOKEN)).resolves.toEqual({ ok: false });
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });

  it.each(["web", "IOS", "", undefined])("plataforma %j", async (plataforma) => {
    await expect(
      registrarDispositivoAction({ plataforma, token: TOKEN } as unknown as Entrada),
    ).resolves.toEqual({ ok: false });
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });

  it.each(tokensMalos)("token %s", async (_caso, token) => {
    await expect(
      registrarDispositivoAction({ plataforma: "android", token } as unknown as Entrada),
    ).resolves.toEqual({ ok: false });
    await expect(olvidarDispositivoAction(token as string)).resolves.toEqual({ ok: false });
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });

  it("sin argumento", async () => {
    await expect(registrarDispositivoAction(null as unknown as Entrada)).resolves.toEqual({
      ok: false,
    });
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });
});

it("los largos límite (32 y 2048) pasan, y son los mismos del check de la tabla", async () => {
  for (const n of [32, 2048]) await olvidarDispositivoAction("a".repeat(n));
  expect(createServiceRoleClient).toHaveBeenCalledTimes(2);
  const sql = readFileSync("supabase/migrations/20261224000001_push_devices.sql", "utf8");
  expect(sql).toContain("check (char_length(token) between 32 and 2048)");
});

it("la base falla → { ok: false }, y el log no lleva el token", async () => {
  await expect(registrarDispositivoAction({ plataforma: "ios", token: TOKEN })).resolves.toEqual({
    ok: false,
  });
  await expect(olvidarDispositivoAction(TOKEN)).resolves.toEqual({ ok: false });
  expect(createServiceRoleClient).toHaveBeenCalledTimes(2);
  expect(warn).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(warn.mock.calls)).not.toContain(TOKEN);
});
