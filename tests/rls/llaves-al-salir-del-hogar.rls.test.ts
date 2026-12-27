/**
 * Migración 20261227000030: la llave del teléfono, la dirección de correo y los códigos de una persona
 * nunca pasan a otra, salga del hogar, borre su cuenta o se disuelva el hogar.
 *
 * Requiere un Supabase de PRUEBAS (ver isolation.test.ts); sin credenciales se omite.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL;
const ANON = process.env.SUPABASE_TEST_ANON_KEY;
const SERVICE = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const ready = Boolean(URL && ANON && SERVICE);

describe.skipIf(!ready)("las llaves no cambian de dueña", () => {
  let admin: SupabaseClient;
  let hogar = "";
  let titular = "";
  let ana = "";
  let marca = "";

  const crear = async (nombre: string) => {
    const { data, error } = await admin.auth.admin.createUser({
      email: `rls-${nombre}-${marca}@example.com`,
      email_confirm: true,
    });
    expect(error).toBeNull();
    return data.user!.id;
  };
  const poner = async (tabla: string, filas: object | object[]) => {
    const { error } = await admin.from(tabla).insert(filas);
    expect(error).toBeNull();
  };
  const una = async (tabla: string, columna: string, valor: string) =>
    (await admin.from(tabla).select("*").eq(columna, valor).maybeSingle()).data;

  beforeAll(() => {
    admin = createClient(URL!, SERVICE!, { auth: { persistSession: false } });
  });

  beforeEach(async () => {
    marca = crypto.randomUUID();
    titular = await crear("titular");
    ana = await crear("ana");
    hogar = crypto.randomUUID();
    await poner("households", { id: hogar, owner_id: titular, name: "Prueba" });
    await admin.from("household_members").upsert(
      [
        { household_id: hogar, user_id: titular, role: "owner", status: "active" },
        { household_id: hogar, user_id: ana, role: "adult", status: "active" },
      ],
      { onConflict: "household_id,user_id" },
    );
    await poner("wallet_ingest_tokens", {
      user_id: ana,
      household_id: hogar,
      token_hash: `h-${marca}`,
    });
    await poner("ingest_addresses", {
      user_id: ana,
      household_id: hogar,
      address: `u${marca}@in.example.com`,
      created_by: ana,
    });
    await poner("ingest_notices", {
      user_id: ana,
      household_id: hogar,
      kind: "gmail_forwarding",
      confirm_code: "000000",
      message_id: `m-${marca}`,
    });
  });

  afterEach(async () => {
    await admin.from("households").delete().eq("id", hogar);
    await admin.auth.admin.deleteUser(ana);
    await admin.auth.admin.deleteUser(titular);
  });

  it("al salir: conserva su llave sin hogar, la dirección se revoca y el código se borra", async () => {
    await admin
      .from("household_members")
      .update({ status: "removed" })
      .eq("household_id", hogar)
      .eq("user_id", ana);
    expect(await una("wallet_ingest_tokens", "token_hash", `h-${marca}`)).toMatchObject({
      user_id: ana,
      household_id: null,
      revoked_at: null,
    });
    const direccion = await una("ingest_addresses", "address", `u${marca}@in.example.com`);
    expect(direccion).toMatchObject({ user_id: ana, household_id: null });
    expect(direccion.revoked_at).not.toBeNull();
    expect(await una("ingest_notices", "message_id", `m-${marca}`)).toBeNull();
  });

  it("cambiar el rol no toca nada", async () => {
    await admin.from("household_members").update({ role: "viewer" }).eq("user_id", ana);
    expect(await una("wallet_ingest_tokens", "token_hash", `h-${marca}`)).toMatchObject({
      household_id: hogar,
    });
    expect(await una("ingest_addresses", "address", `u${marca}@in.example.com`)).toMatchObject({
      revoked_at: null,
    });
  });

  it("al borrar su cuenta: nada pasa a la titular y todo se borra", async () => {
    const { error } = await admin.rpc("reassign_member_rows", { p_member: ana, p_owner: titular });
    expect(error).toBeNull();
    for (const tabla of ["wallet_ingest_tokens", "ingest_addresses", "ingest_notices"]) {
      const { data } = await admin.from(tabla).select("id").eq("user_id", titular);
      expect(data, tabla).toEqual([]);
    }
    expect((await admin.auth.admin.deleteUser(ana)).error).toBeNull();
    expect(await una("wallet_ingest_tokens", "token_hash", `h-${marca}`)).toBeNull();
  });

  it("si la titular disuelve el hogar, los demás conservan la llave de su teléfono", async () => {
    const { error } = await admin.rpc("purge_household", { p_household: hogar });
    expect(error).toBeNull();
    expect(await una("wallet_ingest_tokens", "token_hash", `h-${marca}`)).toMatchObject({
      user_id: ana,
      household_id: null,
      revoked_at: null,
    });
  });
});
