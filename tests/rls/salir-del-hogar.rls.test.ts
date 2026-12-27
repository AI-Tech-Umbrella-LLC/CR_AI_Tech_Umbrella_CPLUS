/**
 * Migración 20261227000031: salir de un hogar termina siempre, aunque las dos personas tengan filas
 * del mismo mes, día o nombre. Cada caso arma ese choque en todas las tablas que lo permiten.
 *
 * Requiere un Supabase de PRUEBAS (ver isolation.test.ts); sin credenciales se omite.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL;
const ANON = process.env.SUPABASE_TEST_ANON_KEY;
const SERVICE = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const ready = Boolean(URL && ANON && SERVICE);
const PW = "Test1234!seguro";

describe.skipIf(!ready)("salir del hogar con filas repetidas", () => {
  let admin: SupabaseClient;
  let hogar = "";
  let titular = "";
  let ana = "";
  let beto = "";
  let sesionTitular: SupabaseClient;
  let sesionAna: SupabaseClient;

  const crear = async (nombre: string) => {
    const email = `rls-${nombre}-${crypto.randomUUID()}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: PW,
      email_confirm: true,
    });
    expect(error).toBeNull();
    const cliente = createClient(URL!, ANON!, { auth: { persistSession: false } });
    await cliente.auth.signInWithPassword({ email, password: PW });
    return { id: data.user!.id, cliente };
  };
  const poner = async (tabla: string, filas: object[]) => {
    const { error } = await admin.from(tabla).insert(filas);
    expect(error, tabla).toBeNull();
  };
  const de = async (tabla: string, quien: string) =>
    (await admin.from(tabla).select("*").eq("user_id", quien)).data ?? [];
  const presupuesto = async () =>
    (await admin.from("budget_items").select("name, amount, user_id").eq("household_id", hogar))
      .data ?? [];

  beforeAll(() => {
    admin = createClient(URL!, SERVICE!, { auth: { persistSession: false } });
  });

  beforeEach(async () => {
    ({ id: titular, cliente: sesionTitular } = await crear("titular"));
    ({ id: ana, cliente: sesionAna } = await crear("ana"));
    ({ id: beto } = await crear("beto"));
    hogar = crypto.randomUUID();
    await poner("households", [{ id: hogar, owner_id: titular, name: "Prueba" }]);
    await admin.from("household_members").upsert(
      [
        { household_id: hogar, user_id: titular, role: "owner", status: "active" },
        { household_id: hogar, user_id: ana, role: "adult", status: "active" },
        { household_id: hogar, user_id: beto, role: "adult", status: "active" },
      ],
      { onConflict: "household_id,user_id" },
    );

    const { data: categoria } = await admin
      .from("expense_categories")
      .select("id")
      .eq("is_system", true)
      .limit(1)
      .single();
    const ambas = (fila: object) =>
      [titular, ana].map((user_id) => ({ user_id, household_id: hogar, ...fila }));
    const valores = { portfolio_value: 7, investment_value: 5, net_worth: 9 };
    await poner("monthly_snapshots", ambas({ period: "2026-11-01" }));
    await poner("net_worth_snapshots", ambas({ period: "2026-11-01" }));
    await poner("rich_life_scores", ambas({ period: "2026-11-01", score: 50 }));
    await poner("rich_life_snapshots", ambas({ period: "2026-11-01" }));
    await poner("portfolio_snapshots", ambas({ date: "2026-12-20", ...valores }));
    // Un día que la titular no tiene: ese sí pasa, aunque el otro choque.
    await poner("portfolio_snapshots", [
      { user_id: ana, household_id: hogar, date: "2026-12-21", ...valores },
    ]);
    await poner("watchlist_symbols", ambas({ symbol: "VOO", asset_type: "etf" }));
    await poner(
      "notification_log",
      ambas({ kind: "registro_diario", channel: "email", sent_on: "2026-12-20" }),
    );
    await poner("user_action_states", ambas({ action_key: "prueba", status: "hecha" }));
    const linea = {
      household_id: hogar,
      type: "expense",
      category_id: categoria!.id,
      name: "Súper",
      currency: "CRC",
      frequency: "mensual",
      period_month: 12,
      period_year: 2026,
    };
    await poner("budget_items", [
      { ...linea, user_id: titular, amount: 123456789 },
      { ...linea, user_id: ana, amount: 50000.75 },
      { ...linea, user_id: beto, amount: 10 },
    ]);
    await poner("transactions", [
      {
        user_id: ana,
        household_id: hogar,
        created_by: ana,
        kind: "gasto",
        amount: 1000,
        currency: "CRC",
        occurred_on: "2026-12-10",
        description: "Prueba",
      },
    ]);
  });

  afterEach(async () => {
    await admin.from("households").delete().eq("id", hogar);
    for (const id of [ana, beto, titular]) await admin.auth.admin.deleteUser(id);
  });

  const comprobarHogar = async () => {
    expect(await de("transactions", titular)).toHaveLength(1);
    // Ninguna línea se pierde ni se suma: la repetida pasa con otro nombre y su mismo monto.
    expect((await presupuesto()).filter((l) => l.user_id === titular)).toEqual(
      expect.arrayContaining([
        { name: "Súper", amount: 123456789, user_id: titular },
        { name: "Súper (2)", amount: 50000.75, user_id: titular },
      ]),
    );
    for (const tabla of [
      "monthly_snapshots",
      "net_worth_snapshots",
      "rich_life_scores",
      "rich_life_snapshots",
    ]) {
      expect(await de(tabla, titular), tabla).toHaveLength(1);
      expect(await de(tabla, ana), tabla).toEqual([]);
    }
    expect((await de("portfolio_snapshots", titular)).map((s) => s.date).sort()).toEqual([
      "2026-12-20",
      "2026-12-21",
    ]);
    expect(await de("notification_log", titular)).toHaveLength(1);
    expect(await de("user_action_states", titular)).toHaveLength(1);
  };

  it("una persona miembro puede borrar su cuenta, y el hogar conserva sus datos", async () => {
    const { error } = await admin.rpc("reassign_member_rows", { p_member: ana, p_owner: titular });
    expect(error).toBeNull();
    await comprobarHogar();
    expect((await admin.auth.admin.deleteUser(ana)).error).toBeNull();
    expect(await de("transactions", titular)).toHaveLength(1);
  });

  it("la titular quita a alguien: sale y sus movimientos pasan, en un solo paso", async () => {
    const { error } = await sesionTitular.rpc("remove_household_member", { p_member: ana });
    expect(error).toBeNull();
    await comprobarHogar();
    expect((await sesionAna.from("transactions").select("id")).data).toEqual([]);
    // Lo que es de Ana sigue siendo de Ana, y lo repetido no queda ligado al hogar.
    expect(await de("notification_log", ana)).toHaveLength(1);
    expect(await de("user_action_states", ana)).toHaveLength(1);
    expect(await de("watchlist_symbols", ana)).toMatchObject([{ household_id: null }]);
  });

  it("si sale otra persona con el mismo nombre, sigue la numeración", async () => {
    for (const p_member of [ana, beto])
      expect((await sesionTitular.rpc("remove_household_member", { p_member })).error).toBeNull();
    expect((await presupuesto()).map((l) => l.name).sort()).toEqual([
      "Súper",
      "Súper (2)",
      "Súper (3)",
    ]);
  });

  it("la app que todavía no se actualizó (dos pasos) también termina", async () => {
    await sesionTitular
      .from("household_members")
      .update({ status: "removed" })
      .eq("household_id", hogar)
      .eq("user_id", ana);
    const r = await sesionTitular.rpc("reassign_removed_member_rows", { p_removed_user: ana });
    expect(r.error).toBeNull();
    await comprobarHogar();
  });

  it("solo la titular puede quitar, nunca a sí misma, y nadie llama al paso interno", async () => {
    expect(
      (await sesionAna.rpc("remove_household_member", { p_member: beto })).error,
    ).not.toBeNull();
    expect(
      (await sesionTitular.rpc("remove_household_member", { p_member: titular })).error,
    ).not.toBeNull();
    const interno = await sesionTitular.rpc("mover_filas_del_hogar", {
      p_de: ana,
      p_a: titular,
      p_hogar: hogar,
    });
    expect(interno.error).not.toBeNull();
    const { data } = await admin
      .from("household_members")
      .select("user_id")
      .eq("household_id", hogar)
      .eq("status", "active");
    expect(data).toHaveLength(3);
    expect(await de("transactions", ana)).toHaveLength(1);
  });

  /**
   * El tope de escaneos (20261227000020) es de quien paga: una fila por titular y mes. Salir del hogar
   * no la mueve, no la borra y no la reinicia.
   */
  describe("el tope de escaneos", () => {
    const periodo = "2026-12-01";
    const plan = async (id: string, valor: string) =>
      expect((await admin.from("profiles").update({ plan: valor }).eq("id", id)).error).toBeNull();
    const reservar = async (p_user: string) => {
      const { data, error } = await admin.rpc("reservar_escaneo", {
        p_user,
        p_periodo: periodo,
        p_tope: 5,
      });
      expect(error).toBeNull();
      return data[0];
    };
    const cerrar = async (p_titular: string, p_resultado: string) =>
      expect(
        (
          await admin.rpc("cerrar_escaneo", {
            p_titular,
            p_periodo: periodo,
            p_resultado,
            p_tokens: 10,
          })
        ).error,
      ).toBeNull();
    const usados = async (titular_id: string) =>
      (
        await admin
          .from("escaneos_del_mes")
          .select("usados")
          .eq("titular_id", titular_id)
          .maybeSingle()
      ).data?.usados;

    beforeEach(async () => {
      await plan(titular, "progrupo");
      await plan(ana, "ninguno");
    });

    it("quien sale deja de gastar el cupo del hogar, y lo ya usado sigue contando", async () => {
      await reservar(titular);
      expect(await reservar(ana)).toMatchObject({ titular, usados: 2, estado: "ok" });
      expect(
        (await sesionTitular.rpc("remove_household_member", { p_member: ana })).error,
      ).toBeNull();
      // El escaneo de Ana quedó a medio camino: se cierra en la fila donde se reservó.
      await cerrar(titular, "fallo");
      expect(await usados(titular)).toBe(1);
      expect(await reservar(ana)).toMatchObject({ estado: "sin_plan" });
      expect(await usados(titular)).toBe(1);
      expect(await usados(ana)).toBeUndefined();
    });

    it("quien sale con su propio plan conserva su propia cuenta", async () => {
      // Usó su plan antes de sumarse al hogar: ya tiene su fila de este mes.
      await plan(titular, "ess");
      await plan(ana, "progrupo");
      expect(await reservar(ana)).toMatchObject({ titular: ana, usados: 1 });
      await reservar(titular);
      expect(
        (await sesionTitular.rpc("remove_household_member", { p_member: ana })).error,
      ).toBeNull();
      expect(await usados(titular)).toBe(1);
      expect(await reservar(ana)).toMatchObject({ titular: ana, usados: 2 });
    });

    it("una persona miembro borra su cuenta: el cupo del hogar no cambia", async () => {
      await plan(titular, "ess");
      await plan(ana, "progrupo");
      await reservar(ana);
      await reservar(titular);
      const r = await admin.rpc("reassign_member_rows", { p_member: ana, p_owner: titular });
      expect(r.error).toBeNull();
      expect((await admin.auth.admin.deleteUser(ana)).error).toBeNull();
      expect(await usados(titular)).toBe(1);
      expect(await usados(ana)).toBeUndefined();
    });

    it("la titular borra su cuenta: su fila se borra y un escaneo a medio camino no falla", async () => {
      await reservar(ana);
      expect((await admin.rpc("purge_household", { p_household: hogar })).error).toBeNull();
      expect((await admin.auth.admin.deleteUser(titular)).error).toBeNull();
      expect(await usados(titular)).toBeUndefined();
      await cerrar(titular, "leido");
      expect(await usados(titular)).toBeUndefined();
      expect(await reservar(ana)).toMatchObject({ estado: "sin_plan" });
    });
  });
});
