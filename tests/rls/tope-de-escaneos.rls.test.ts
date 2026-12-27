/**
 * El contador de escaneos contra un Supabase REAL (se salta sin credenciales): el cupo es del hogar
 * y dos personas a la vez no pueden gastar las dos el último.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const BASE = process.env.SUPABASE_TEST_URL;
const KEY = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const ANON = process.env.SUPABASE_TEST_ANON_KEY;
const ready = Boolean(BASE && KEY && ANON);
const PERIODO = "2026-12-01";

const pedir = (ruta: string, init: { method?: string; body?: unknown; key?: string } = {}) =>
  fetch(`${BASE}${ruta}`, {
    method: init.method ?? "POST",
    headers: {
      apikey: init.key ?? KEY!,
      Authorization: `Bearer ${init.key ?? KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

type Fila = { titular: string; usados: number; estado: string };

describe.skipIf(!ready)("tope de escaneos por hogar", () => {
  let dueno = "";
  let invitada = "";
  let sola = "";

  const crear = async (n: string) => {
    const r = await pedir("/auth/v1/admin/users", {
      body: {
        email: `escaneos-${n}-${Date.now()}@example.com`,
        password: "Test1234!seguro",
        email_confirm: true,
      },
    });
    const { id } = (await r.json()) as { id?: string };
    if (!id) throw new Error("no se pudo crear el usuario de prueba");
    return id;
  };
  const reservar = async (u: string, tope: number): Promise<Fila> => {
    const r = await pedir("/rest/v1/rpc/reservar_escaneo", {
      body: { p_user: u, p_periodo: PERIODO, p_tope: tope },
    });
    if (!r.ok) throw new Error(await r.text());
    return ((await r.json()) as Fila[])[0]!;
  };
  const cerrar = (titular: string, resultado: string) =>
    pedir("/rest/v1/rpc/cerrar_escaneo", {
      body: { p_titular: titular, p_periodo: PERIODO, p_resultado: resultado, p_tokens: 10 },
    });

  beforeAll(async () => {
    [dueno, invitada, sola] = [await crear("d"), await crear("i"), await crear("s")];
    await pedir(`/rest/v1/profiles?id=eq.${dueno}`, { method: "PATCH", body: { plan: "ess" } });
    const h = await pedir("/rest/v1/households", {
      body: { owner_id: dueno, name: "Prueba", type: "pareja" },
    });
    const [hogar] = (await h.json()) as { id: string }[];
    await pedir("/rest/v1/household_members", {
      body: [
        { household_id: hogar!.id, user_id: dueno, role: "owner", status: "active" },
        { household_id: hogar!.id, user_id: invitada, role: "adult", status: "active" },
      ],
    });
  });

  afterAll(async () => {
    for (const id of [invitada, dueno, sola]) {
      if (id) await pedir(`/auth/v1/admin/users/${id}`, { method: "DELETE" });
    }
  });

  it("dueño e invitada gastan el mismo cupo", async () => {
    expect(await reservar(dueno, 20)).toEqual({ titular: dueno, usados: 1, estado: "ok" });
    expect(await reservar(invitada, 20)).toEqual({ titular: dueno, usados: 2, estado: "ok" });
  });

  it("lo ilegible y lo que falla devuelven el cupo", async () => {
    await cerrar(dueno, "ilegible");
    await cerrar(dueno, "fallo");
    expect((await reservar(dueno, 20)).usados).toBe(1);
  });

  it("30 escaneos a la vez entre los dos: pasan exactamente los que quedan", async () => {
    const r = await Promise.all(
      Array.from({ length: 30 }, (_, i) => reservar(i % 2 ? dueno : invitada, 20)),
    );
    expect(r.filter((x) => x.estado === "ok")).toHaveLength(19);
    expect(r.filter((x) => x.estado === "tope")).toHaveLength(11);
  });

  it("sin un plan con tope no abre contador", async () => {
    expect((await reservar(sola, 20)).estado).toBe("sin_plan");
  });

  it("nadie lo lee ni lo mueve sin la llave del servidor", async () => {
    const lee = await pedir("/rest/v1/escaneos_del_mes?select=usados", {
      method: "GET",
      key: ANON,
    });
    expect(lee.ok).toBe(false);
    const mueve = await pedir("/rest/v1/rpc/cerrar_escaneo", {
      key: ANON,
      body: { p_titular: dueno, p_periodo: PERIODO, p_resultado: "fallo" },
    });
    expect(mueve.ok).toBe(false);
  });
});
