/**
 * RLS de `ai_consents`: cada quien ve y agrega solo lo suyo, nadie edita ni borra, y la fecha la
 * pone la base. Es la constancia del permiso: si se pudiera reescribir, no probaría nada.
 *
 * Requiere un Supabase de PRUEBAS con las migraciones aplicadas. Sin credenciales, se omite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.SUPABASE_TEST_URL;
const ANON = process.env.SUPABASE_TEST_ANON_KEY;
const SERVICE = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const ready = Boolean(URL && ANON && SERVICE);
const pw = "Test1234!seguro";

describe.skipIf(!ready)("RLS · permiso de la IA (ai_consents)", () => {
  let admin: SupabaseClient;
  const quien: { id: string; db: SupabaseClient }[] = [];

  beforeAll(async () => {
    admin = createClient(URL!, SERVICE!, { auth: { persistSession: false } });
    for (const letra of ["a", "b"]) {
      const email = `ia-${letra}-${Date.now()}@example.com`;
      const u = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true });
      const db = createClient(URL!, ANON!, { auth: { persistSession: false } });
      await db.auth.signInWithPassword({ email, password: pw });
      quien.push({ id: u.data.user!.id, db });
    }
  });
  afterAll(async () => {
    for (const { id } of quien) await admin.auth.admin.deleteUser(id);
  });

  const fila = (user_id: string, extra = {}) => ({
    user_id,
    decision: "permitido",
    version: "2026-12-27",
    ...extra,
  });

  it("agrega lo suyo y el otro no lo ve", async () => {
    const [a, b] = quien;
    expect((await a!.db.from("ai_consents").insert(fila(a!.id))).error).toBeNull();
    expect((await a!.db.from("ai_consents").select("id")).data).toHaveLength(1);
    expect((await b!.db.from("ai_consents").select("id")).data).toEqual([]);
  });

  it("no agrega en nombre de otro, ni elige la fecha, ni inventa una decisión", async () => {
    const [a, b] = quien;
    const db = b!.db;
    expect((await db.from("ai_consents").insert(fila(a!.id))).error).not.toBeNull();
    const conFecha = fila(b!.id, { created_at: "2020-01-01T00:00:00Z" });
    expect((await db.from("ai_consents").insert(conFecha)).error).not.toBeNull();
    expect((await db.from("ai_consents").insert(fila(b!.id, { decision: "si" }))).error).not.toBeNull();
  });

  it("nadie la edita ni la borra, tampoco su dueño", async () => {
    const [a] = quien;
    const db = a!.db;
    const cambio = await db.from("ai_consents").update({ decision: "retirado" }).eq("user_id", a!.id);
    expect(cambio.error).not.toBeNull();
    expect((await db.from("ai_consents").delete().eq("user_id", a!.id)).error).not.toBeNull();
    const { data } = await admin.from("ai_consents").select("decision").eq("user_id", a!.id);
    expect(data).toEqual([{ decision: "permitido" }]);
  });
});
