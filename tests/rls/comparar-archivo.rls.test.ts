/**
 * El archivo del banco contra una base de verdad: se corren las acciones que usa la app, con el
 * cliente de sesión de cada persona, así que mandan las políticas y la clave primaria reales.
 *
 *  · doble toque, dos pedidos a la vez y el mismo archivo dos veces no duplican;
 *  · un mes con más movimientos de los que la API devuelve por página no queda cortado;
 *  · en un hogar se compara contra lo de todos; otra cuenta no ve nada de eso;
 *  · un pago que llegó por notificación espera una sola vez, aunque hayan llegado varios avisos.
 *
 * Requiere un Supabase de PRUEBAS (ver isolation.test.ts); sin credenciales se omite.
 * Datos inventados.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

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

import type { PagoWallet } from "@/lib/ingestion/wallet/ingest";
import { buscarPareja, type Canal } from "@/lib/ingestion/telefono/un-solo-gasto";
import { guardarPago, pagosDelTelefono } from "@/lib/ingestion/wallet/registro";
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

  describe("los pagos que llegan por notificación", () => {
    let n = 0;
    /** Lo mismo que hace `/api/ingest/wallet`: mirar lo reciente, decidir y guardar. */
    const llega = async (
      canal: Canal,
      over: { amount?: number | null; merchant?: string | null } = {},
    ): Promise<string> => {
      const pago = {
        canal,
        amount: 2500,
        currency: "CRC",
        occurredOn: "2026-07-15",
        merchant: "Café Prueba",
        walletCard: null,
        cardLast4: null,
        confidence: 0.9,
        rawText: null,
        externalRef: `${canal}:${carla.id}:${(n += 1)}`,
        ...over,
      } as PagoWallet;
      const recientes = (await pagosDelTelefono(admin, carla.id))!;
      const pareja = buscarPareja(pago, recientes, Date.now());
      const g = await guardarPago(admin, carla.id, pago, {
        vistos: recientes.map((r) => r.id),
        ...(pareja.tipo === "misma" ? { unirA: pareja.pago.id } : {}),
      });
      return g.resultado;
    };
    const cafe = fila("2026-07-16", "CAFE PRUEBA SAN JOSE", 2500);

    beforeEach(async () => {
      como(carla);
      await admin.from("ingest_proposals").delete().eq("user_id", carla.id);
    });

    it("el toque y la notificación de una compra son un pago que espera; la segunda compra falta", async () => {
      expect(await llega("toque")).toBe("creado");
      expect(await llega("notificacion:wallet")).toBe("unido");
      expect(await llega("notificacion:app")).toBe("unido");
      expect(await comparar([cafe])).toMatchObject({
        esperando: 1,
        faltantes: [],
        puedeSer: [],
        completa: false,
      });
      const dos = await comparar([cafe, cafe]);
      expect(dos.esperando).toBe(1);
      expect(dos.faltantes).toHaveLength(1);
    });

    it("dos compras iguales, con sus dos avisos cada una, son dos que esperan", async () => {
      await llega("toque");
      await llega("notificacion:wallet");
      await llega("toque");
      await llega("notificacion:wallet");
      expect(await comparar([cafe, cafe])).toMatchObject({ esperando: 2, faltantes: [] });
    });

    it("al toque sin monto se lo puso la notificación: calza por el monto y no por parecido", async () => {
      expect(await llega("toque", { amount: null })).toBe("creado");
      expect(await comparar([cafe])).toMatchObject({ esperando: 1, puedeSer: [{}] });
      expect(await llega("notificacion:wallet")).toBe("completado");
      expect(await comparar([cafe])).toMatchObject({ esperando: 1, puedeSer: [], faltantes: [] });
    });

    it("una notificación sin comercio calza por el monto, y la duda no tapa otra que falta", async () => {
      await llega("toque");
      expect(await llega("notificacion:sms", { merchant: null })).toBe("creado");
      const r = await comparar([cafe, fila("2026-07-16", "FARMACIA SOL", 7100)]);
      expect(r.esperando).toBe(1);
      expect(r.faltantes.map((f) => f.indice)).toEqual([1]);
    });

    it("ya guardado, cuenta como registrado y no como en espera", async () => {
      await llega("notificacion:app");
      const { data, error } = await admin
        .from("transactions")
        .insert({
          user_id: carla.id,
          kind: "gasto",
          amount: 2500,
          currency: "CRC",
          occurred_on: "2026-07-15",
          merchant_or_source: "Café Prueba",
          description: "Café Prueba",
          origin: "apple_wallet",
        })
        .select("id")
        .single();
      expect(error).toBeNull();
      await admin
        .from("ingest_proposals")
        .update({ status: "confirmed", merged_into: data!.id })
        .eq("user_id", carla.id);
      expect(await comparar([cafe])).toMatchObject({
        registradas: 1,
        esperando: 0,
        completa: true,
      });
    });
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
