/**
 * Un solo gasto, con garantía de la base (migración 20261227000001): el mismo pago por dos caminos a la
 * vez deja una fila, y dos compras iguales dejan dos. Y nadie con sesión puede llamar a la función.
 *
 * Usa el código de la app (`pagosDelTelefono` y `guardarPago`) con peticiones simultáneas de verdad.
 * Requiere un Supabase de PRUEBAS (ver isolation.test.ts); sin credenciales se omite.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import type { PagoWallet } from "@/lib/ingestion/wallet/ingest";
import { buscarPareja, type Canal } from "@/lib/ingestion/telefono/un-solo-gasto";

vi.mock("server-only", () => ({}));

const URL = process.env.SUPABASE_TEST_URL;
const ANON = process.env.SUPABASE_TEST_ANON_KEY;
const SERVICE = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const ready = Boolean(URL && ANON && SERVICE);
const PW = "Test1234!seguro";

describe.skipIf(!ready)("guardar_pago_del_telefono", () => {
  let admin: SupabaseClient<Database>;
  let ana: SupabaseClient<Database>;
  let anaId = "";
  let n = 0;

  const pago = (canal: Canal, over: Partial<PagoWallet> = {}): PagoWallet => ({
    canal,
    amount: 2500,
    currency: "CRC",
    occurredOn: "2026-12-27",
    merchant: "CAFE PRUEBA",
    walletCard: null,
    cardLast4: null,
    confidence: 0.9,
    rawText: null,
    externalRef: `${canal}:${(n += 1)}`,
    ...over,
  });

  /** Lo mismo que hace la ruta: mirar, decidir y guardar; si algo cambió, otra vez. */
  async function llega(p: PagoWallet): Promise<string> {
    const { guardarPago, pagosDelTelefono } = await import("@/lib/ingestion/wallet/registro");
    for (let i = 0; i < 20; i += 1) {
      const recientes = (await pagosDelTelefono(admin, anaId))!;
      const pareja = buscarPareja(p, recientes, Date.now());
      const g = await guardarPago(admin, anaId, p, {
        vistos: recientes.map((r) => r.id),
        ...(pareja.tipo === "misma" ? { unirA: pareja.pago.id } : {}),
      });
      if (g.resultado !== "cambio") return g.resultado;
    }
    throw new Error("no terminó");
  }
  const cola = async () =>
    (await admin.from("ingest_proposals").select("*").eq("user_id", anaId)).data!;

  beforeAll(async () => {
    admin = createClient<Database>(URL!, SERVICE!, { auth: { persistSession: false } });
    const email = `rls-telefono-${Date.now()}@example.com`;
    const { data } = await admin.auth.admin.createUser({
      email,
      password: PW,
      email_confirm: true,
    });
    anaId = data.user!.id;
    ana = createClient<Database>(URL!, ANON!, { auth: { persistSession: false } });
    await ana.auth.signInWithPassword({ email, password: PW });
  });
  beforeEach(async () => {
    await admin.from("ingest_proposals").delete().eq("user_id", anaId);
  });
  afterAll(async () => {
    if (anaId) await admin.auth.admin.deleteUser(anaId);
  });

  it("el mismo pago por tres caminos a la vez queda una vez (10 rondas)", async () => {
    for (let ronda = 0; ronda < 10; ronda += 1) {
      await admin.from("ingest_proposals").delete().eq("user_id", anaId);
      const canales: Canal[] = ["toque", "notificacion:wallet", "notificacion:app"];
      const r = await Promise.all(canales.map((c) => llega(pago(c))));
      expect(r.sort()).toEqual(["creado", "unido", "unido"]);
      const filas = await cola();
      expect(filas).toHaveLength(1);
      expect(filas[0]!.llego_por!.sort()).toEqual([...canales].sort());
    }
  });

  it("dos compras iguales, con sus dos avisos cada una y todo a la vez, son dos", async () => {
    await Promise.all(
      (["toque", "toque", "notificacion:wallet", "notificacion:wallet"] as Canal[]).map((c) =>
        llega(pago(c)),
      ),
    );
    const filas = await cola();
    expect(filas).toHaveLength(2);
    for (const f of filas) expect(f.llego_por).toHaveLength(2);
  });

  it("el mismo aviso repetido no suma nada", async () => {
    const aviso = pago("notificacion:wallet");
    const r = await Promise.all([llega(aviso), llega(aviso), llega(pago("toque"))]);
    expect(r.filter((x) => x === "repetido")).toHaveLength(1);
    expect(await cola()).toHaveLength(1);
  });

  it("completa el monto que faltaba, y «Cómo llegó» pasa al gasto", async () => {
    expect(await llega({ ...pago("toque"), amount: null } as unknown as PagoWallet)).toBe("creado");
    expect((await cola())[0]).toMatchObject({ status: "sin_monto", amount: null });
    expect(await llega(pago("notificacion:app"))).toBe("completado");
    const [fila] = await cola();
    expect(fila).toMatchObject({ status: "pending", amount: 2500 });

    const { data: gasto, error } = await admin
      .from("transactions")
      .insert({
        user_id: anaId,
        kind: "gasto",
        amount: 2500,
        currency: "CRC",
        occurred_on: "2026-12-27",
        origin: "apple_wallet",
        source: "apple_wallet",
      })
      .select("id")
      .single();
    expect(error).toBeNull();
    // Como al confirmar en la bandeja: con la sesión de la persona.
    await ana.from("ingest_proposals").update({ status: "confirmed" }).eq("id", fila!.id);
    await ana.from("ingest_proposals").update({ merged_into: gasto!.id }).eq("id", fila!.id);
    const { data } = await ana
      .from("transactions")
      .select("llego_por")
      .eq("id", gasto!.id)
      .single();
    expect(data?.llego_por).toEqual(["toque", "notificacion:app"]);
  });

  it("con sesión no se puede llamar a la función", async () => {
    const { error } = await ana.rpc("guardar_pago_del_telefono", {
      p_pago: { user_id: anaId, external_ref: "x", currency: "CRC", amount: 1 },
      p_canal: "toque",
    });
    expect(error?.code).toBe("42501");
    expect(await cola()).toHaveLength(0);
  });
});
