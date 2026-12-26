/**
 * RLS de lo que agrega la migración 20261226000003: «No, son dos» (ingest_proposals.pagos_distintos) y
 * el cierre del aviso del correo callado (user_settings.correo_callado_cerrado). Otra cuenta no los lee
 * ni los escribe.
 *
 * Requiere un Supabase de PRUEBAS (ver isolation.test.ts); sin credenciales se omite.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL;
const ANON = process.env.SUPABASE_TEST_ANON_KEY;
const SERVICE = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const ready = Boolean(URL && ANON && SERVICE);
const PW = "Test1234!seguro";

describe.skipIf(!ready)("RLS de la vigilancia del correo", () => {
  let admin: SupabaseClient;
  let ana: SupabaseClient;
  let beto: SupabaseClient;
  let anaId = "";
  let betoId = "";
  let avisoId = "";

  const crear = async (nombre: string) => {
    const email = `rls-${nombre}-${Date.now()}@example.com`;
    const { data } = await admin.auth.admin.createUser({
      email,
      password: PW,
      email_confirm: true,
    });
    const cliente = createClient(URL!, ANON!, { auth: { persistSession: false } });
    await cliente.auth.signInWithPassword({ email, password: PW });
    return { id: data.user!.id, cliente };
  };
  const delAviso = async () =>
    (await admin.from("ingest_proposals").select("pagos_distintos").eq("id", avisoId).single())
      .data?.pagos_distintos;
  const cerrado = async () =>
    (
      await admin
        .from("user_settings")
        .select("correo_callado_cerrado")
        .eq("user_id", anaId)
        .single()
    ).data?.correo_callado_cerrado;

  beforeAll(async () => {
    admin = createClient(URL!, SERVICE!, { auth: { persistSession: false } });
    ({ id: anaId, cliente: ana } = await crear("ana"));
    ({ id: betoId, cliente: beto } = await crear("beto"));
    const { data, error } = await admin
      .from("ingest_proposals")
      .insert({
        user_id: anaId,
        kind: "gasto",
        amount: 2500,
        currency: "CRC",
        occurred_on: "2026-12-10",
        source_kind: "bank_notification",
        bank_code: "BAC",
      })
      .select("id")
      .single();
    expect(error).toBeNull();
    avisoId = data!.id;
  });

  afterAll(async () => {
    if (anaId) await admin.auth.admin.deleteUser(anaId);
    if (betoId) await admin.auth.admin.deleteUser(betoId);
  });

  it("otra cuenta no puede escribir la respuesta en un aviso ajeno, ni leerla", async () => {
    const { data } = await beto
      .from("ingest_proposals")
      .update({ pagos_distintos: ["wallet:x"] })
      .eq("id", avisoId)
      .select("id");
    expect(data ?? []).toHaveLength(0);
    expect(await delAviso()).toBeNull();
    const { data: leidas } = await beto
      .from("ingest_proposals")
      .select("id")
      .not("pagos_distintos", "is", null);
    expect(leidas ?? []).toHaveLength(0);
  });

  it("la dueña sí la escribe y la lee", async () => {
    const { error } = await ana
      .from("ingest_proposals")
      .update({ pagos_distintos: ["wallet:x"] })
      .eq("id", avisoId);
    expect(error).toBeNull();
    const { data } = await ana
      .from("ingest_proposals")
      .select("id, pagos_distintos")
      .not("pagos_distintos", "is", null);
    expect(data).toEqual([{ id: avisoId, pagos_distintos: ["wallet:x"] }]);
  });

  it("el cierre del aviso arranca vacío, lo escribe su dueña y no otra cuenta", async () => {
    expect(await cerrado()).toEqual({});
    const { data } = await beto
      .from("user_settings")
      .update({ correo_callado_cerrado: { BAC: "2026-12-26T18:00:00Z" } })
      .eq("user_id", anaId)
      .select("user_id");
    expect(data ?? []).toHaveLength(0);
    expect(await cerrado()).toEqual({});

    const { error } = await ana
      .from("user_settings")
      .update({ correo_callado_cerrado: { BAC: "2026-12-26T18:00:00Z" } })
      .eq("user_id", anaId);
    expect(error).toBeNull();
    expect(await cerrado()).toEqual({ BAC: "2026-12-26T18:00:00Z" });
  });
});
