/**
 * El archivo del banco contra una base de verdad: se corren las acciones que usa la app, con el
 * cliente de sesión de cada persona, así que mandan las políticas y la clave primaria reales.
 *
 *  · doble toque, dos pedidos a la vez y el mismo archivo dos veces no duplican;
 *  · un mes con más movimientos de los que la API devuelve por página no queda cortado;
 *  · en un hogar se compara contra lo de todos; otra cuenta no ve nada de eso.
 *
 * Requiere un Supabase de PRUEBAS (ver isolation.test.ts); sin credenciales se omite.
 * Datos inventados.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ quien: { id: "", cliente: null as unknown } }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  requireUser: async () => ({ id: h.quien.id }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => h.quien.cliente,
}));
vi.mock("@/modules/financial-base/services/base-service", () => ({
  getPrimaryCurrency: async () => "CRC",
  getDisplayCurrency: async () => "CRC",
}));

import {
  agregarDelArchivoAction,
  compararArchivoAction,
} from "@/modules/financial-base/api/comparar-archivo-actions";

const URL = process.env.SUPABASE_TEST_URL;
const ANON = process.env.SUPABASE_TEST_ANON_KEY;
const SERVICE = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const ready = Boolean(URL && ANON && SERVICE);
const PW = "Test1234!seguro";

type Persona = { id: string; cliente: SupabaseClient };

const fila = (occurredOn: string, description: string, amount: number) => ({
  kind: "gasto",
  currency: "CRC",
  occurredOn,
  description,
  amount,
});
const archivo = (filas: unknown[]) => ({ filas, sinEntender: 0 });

describe.skipIf(!ready)("comparar el archivo del banco", () => {
  let admin: SupabaseClient;
  const personas: Persona[] = [];
  let hogar = "";

  const crear = async (nombre: string): Promise<Persona> => {
    const email = `rls-archivo-${nombre}-${Date.now()}@example.com`;
    const { data } = await admin.auth.admin.createUser({
      email,
      password: PW,
      email_confirm: true,
    });
    const cliente = createClient(URL!, ANON!, { auth: { persistSession: false } });
    await cliente.auth.signInWithPassword({ email, password: PW });
    const persona = { id: data.user!.id, cliente };
    personas.push(persona);
    return persona;
  };
  const como = (p: Persona) => {
    h.quien = p;
  };
  const cuantas = async (p: Persona) =>
    (
      await admin
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", p.id)
    ).count;
  const comparar = async (filas: unknown[]) => {
    const r = await compararArchivoAction(archivo(filas));
    if (!r.ok) throw new Error(r.message);
    return r.comparacion;
  };

  let ana: Persona;
  let beto: Persona;
  let carla: Persona;

  beforeAll(async () => {
    admin = createClient(URL!, SERVICE!, { auth: { persistSession: false } });
    ana = await crear("ana");
    beto = await crear("beto");
    carla = await crear("carla");
    const { data, error } = await admin
      .from("households")
      .insert({ name: "Hogar de prueba", owner_id: ana.id })
      .select("id")
      .single();
    expect(error).toBeNull();
    hogar = data!.id;
    await admin.from("household_members").upsert(
      [
        { household_id: hogar, user_id: ana.id, role: "owner", status: "active" },
        { household_id: hogar, user_id: beto.id, role: "adult", status: "active" },
      ],
      { onConflict: "household_id,user_id" },
    );
  });

  afterAll(async () => {
    if (hogar) await admin.from("households").delete().eq("id", hogar);
    for (const p of personas) await admin.auth.admin.deleteUser(p.id);
  });

  it("dos pedidos a la vez, un segundo toque y el mismo archivo otra vez: se guarda una sola", async () => {
    como(carla);
    const cafes = [
      fila("2026-11-05", "Café Luna", 1800),
      fila("2026-11-05", "Café Luna", 1800),
      fila("2026-11-06", "Pago de tarjeta", 40000),
    ];
    const antes = await comparar(cafes);
    expect(antes.faltantes.map((f) => f.indice)).toEqual([0, 1]);

    const [a, b] = await Promise.all([
      agregarDelArchivoAction(archivo(cafes), [0, 1]),
      agregarDelArchivoAction(archivo(cafes), [0, 1]),
    ]);
    expect(a.ok && b.ok).toBe(true);
    expect((a.ok ? a.agregados : 0) + (b.ok ? b.agregados : 0)).toBe(2);
    expect(await cuantas(carla)).toBe(2);

    const otra = await agregarDelArchivoAction(archivo(cafes), [0, 1]);
    expect(otra).toMatchObject({ ok: true, agregados: 0, sinAgregar: 0 });
    expect(await cuantas(carla)).toBe(2);

    const despues = await comparar(cafes.slice(0, 2));
    expect(despues).toMatchObject({ registradas: 2, total: 2, completa: true });
  });

  it("el hogar compara contra lo de todos; quien no es del hogar no lo ve", async () => {
    como(ana);
    const super1 = [fila("2026-10-10", "Super Norte", 23450.75)];
    await agregarDelArchivoAction(archivo(super1), [0]);

    como(beto);
    expect((await comparar(super1)).completa).toBe(true);
    await agregarDelArchivoAction(archivo(super1), [0]);
    expect(await cuantas(beto)).toBe(0);

    como(carla);
    expect((await comparar(super1)).registradas).toBe(0);
  });

  it("los pagos que esperan son los que la persona puede ver", async () => {
    const heladeria = [fila("2026-09-09", "HELADERIA RIO CENTRO", 3400)];
    await admin.from("ingest_proposals").insert({
      user_id: carla.id,
      kind: "gasto",
      amount: null,
      status: "sin_monto",
      currency: "CRC",
      occurred_on: "2026-09-09",
      merchant: "Heladería Río",
      source_kind: "apple_wallet",
    });
    como(carla);
    expect(await comparar(heladeria)).toMatchObject({ esperando: 1, faltantes: [] });
    como(beto);
    expect(await comparar(heladeria)).toMatchObject({ esperando: 0 });
  });

  it("un mes con más movimientos que una página de la API no queda cortado", async () => {
    const mes = Array.from({ length: 1230 }, (_, i) =>
      fila(`2026-08-${String((i % 31) + 1).padStart(2, "0")}`, `Comercio ${i}`, 500 + i),
    );
    como(carla);
    const r = await agregarDelArchivoAction(
      archivo(mes),
      mes.map((_, i) => i),
    );
    expect(r).toMatchObject({ ok: true, agregados: 1230, sinAgregar: 0 });
    expect(await comparar(mes)).toMatchObject({ registradas: 1230, completa: true });
  }, 60_000);
});
