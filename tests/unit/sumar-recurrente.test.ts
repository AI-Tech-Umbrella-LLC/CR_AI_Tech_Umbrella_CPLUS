/**
 * «Un cargo se repite · Sumar» (Flujo · Recurrentes). Lo que hay que demostrar:
 *  - la tarjeta dice lo que dice el mockup y solo propone un cargo con sobre;
 *  - un cargo sumado se reconoce pagado con el gasto de SU sobre aunque su línea vaya sin sobre;
 *  - lo sumado no se vuelve a proponer;
 *  - la plantilla se crea con hogar, de gasto, activa y con su sobre; quitarla la deja inactiva;
 *  - las lecturas no rompen si la columna o la consulta fallan;
 *  - la acción vuelve a detectar en el servidor y no suma lo que la pantalla diga.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  hogar: "hh-1" as string | null,
  /** Lo que devuelve cada consulta a `recurring_items`, y lo que se le pidió. */
  filas: [] as Record<string, unknown>[],
  error: null as null | { message: string },
  lanza: false,
  pedidos: [] as { op: string; payload?: unknown; filtros: [string, ...unknown[]][] }[],
}));

function consulta(op: string, payload?: unknown) {
  const pedido = { op, payload, filtros: [] as [string, ...unknown[]][] };
  h.pedidos.push(pedido);
  const q: Record<string, unknown> = {};
  for (const f of ["select", "in", "eq", "not", "order"])
    q[f] = (...args: unknown[]) => {
      pedido.filtros.push([f, ...args]);
      return q;
    };
  q.single = async () => ({ data: { id: "nuevo-1" }, error: h.error });
  // Con error devuelve igual las filas: el servicio tiene que mirar el error, no solo los datos.
  q.then = (ok: (v: unknown) => unknown) => ok({ data: h.filas, error: h.error });
  return q;
}
const db = {
  from: (tabla: string) => {
    if (h.lanza) throw new Error("sin red");
    expect(tabla).toBe("recurring_items");
    return {
      select: (...a: unknown[]) =>
        (consulta("select") as { select: (...x: unknown[]) => unknown }).select(...a),
      insert: (payload: unknown) => consulta("insert", payload),
      update: (payload: unknown) => consulta("update", payload),
    };
  },
};
vi.mock("@/lib/auth/auth-context", () => ({ resolveAuth: async () => ({ db, userId: "u-1" }) }));
vi.mock("@/lib/household/active", () => ({
  getActiveHouseholdId: async () => h.hogar,
  householdMemberIds: async () => ["u-1", "u-2"],
}));

import {
  crearRecurrenteSumado,
  listRecurrentesSumados,
  quitarRecurrenteSumado,
  sobresDeRecurrentes,
} from "@/modules/financial-base/services/recurrentes-sumados-service";
import { lineasDeGastoDe } from "@/modules/financial-base/services/free-to-spend-service";
import { imputarCompromisos } from "@/modules/financial-base/engine/free-to-spend";

import {
  cargoQueSeRepiteV2,
  mesesSeguidosALaVista,
  sumadosALaVista,
} from "../../src/app/(mobile)/m/lib/cargo-que-se-repite-v2";

const fmt = (n: number) => `₡${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
const cargo = (o: Record<string, unknown> = {}) => ({
  clave: "netflix",
  nombre: "Netflix",
  monto: 6900,
  mesesSeguidos: 3,
  categoriaId: "subs",
  ...o,
});

beforeEach(() => {
  h.hogar = "hh-1";
  h.filas = [];
  h.error = null;
  h.lanza = false;
  h.pedidos = [];
});

describe("la tarjeta", () => {
  it("dice lo del mockup, con el comercio para saber de cuál se trata", () => {
    expect(cargoQueSeRepiteV2([cargo()], fmt)).toEqual({
      clave: "netflix",
      titulo: "Un cargo de ₡6.900 se repite",
      nota: "Netflix · tercer mes seguido. ¿Lo sumamos?",
      etiqueta: "Sumar Netflix a tus recurrentes",
    });
    // Sin nombre de comercio, el texto exacto del mockup.
    expect(cargoQueSeRepiteV2([cargo({ nombre: "  " })], fmt)).toMatchObject({
      nota: "Tercer mes seguido. ¿Lo sumamos?",
      etiqueta: "Sumar este cargo a tus recurrentes",
    });
  });

  it("propone el primero CON sobre (ya vienen ordenados por monto); sin ninguno, nada", () => {
    expect(
      cargoQueSeRepiteV2(
        [cargo({ clave: "a", categoriaId: null, monto: 90000 }), cargo({ clave: "b" })],
        fmt,
      )?.clave,
    ).toBe("b");
    expect(cargoQueSeRepiteV2([cargo({ categoriaId: null })], fmt)).toBeNull();
    expect(cargoQueSeRepiteV2([], fmt)).toBeNull();
  });

  it("los meses seguidos, en palabras hasta el undécimo", () => {
    expect([3, 4, 5, 6, 7, 8, 9, 10, 11].map(mesesSeguidosALaVista)).toEqual([
      "tercer mes seguido",
      "cuarto mes seguido",
      "quinto mes seguido",
      "sexto mes seguido",
      "séptimo mes seguido",
      "octavo mes seguido",
      "noveno mes seguido",
      "décimo mes seguido",
      "undécimo mes seguido",
    ]);
    expect(mesesSeguidosALaVista(12)).toBe("12 meses seguidos");
    expect(cargoQueSeRepiteV2([cargo({ nombre: "", mesesSeguidos: 14 })], fmt)?.nota).toBe(
      "14 meses seguidos. ¿Lo sumamos?",
    );
  });

  it("lo sumado se lista con cuánto al mes, en su moneda", () => {
    expect(
      sumadosALaVista(
        [
          { id: "1", nombre: " Spotify ", monto: 4500, moneda: "CRC" },
          { id: "2", nombre: "", monto: 10, moneda: "USD" },
        ],
        (n, m) => `${m} ${n}`,
      ),
    ).toEqual([
      { id: "1", nombre: "Spotify", detalle: "CRC 4500 al mes" },
      { id: "2", nombre: "Cargo recurrente", detalle: "USD 10 al mes" },
    ]);
  });
});

describe("un cargo sumado se reconoce pagado con el gasto de su sobre", () => {
  const items = [
    {
      id: "l1",
      type: "expense",
      name: "Netflix",
      amount: 6900,
      currency: "CRC",
      categoryId: null,
      sourceKind: "recurring",
      sourceId: "r1",
    },
    {
      id: "l2",
      type: "expense",
      name: "Súper",
      amount: 200000,
      currency: "CRC",
      categoryId: "super",
      sourceKind: "manual",
      sourceId: null,
    },
    {
      id: "l3",
      type: "expense",
      name: "Otro recurrente",
      amount: 1000,
      currency: "CRC",
      categoryId: null,
      sourceKind: "recurring",
      sourceId: "r2",
    },
    {
      id: "l4",
      type: "expense",
      name: "Cuota",
      amount: 50000,
      currency: "CRC",
      categoryId: "deudas",
      sourceKind: "debt",
      sourceId: "d1",
    },
    {
      id: "l5",
      type: "expense",
      name: "Aporte",
      amount: 30000,
      currency: "CRC",
      categoryId: null,
      sourceKind: "goal",
      sourceId: "g1",
    },
  ] as Parameters<typeof lineasDeGastoDe>[0];
  const sobres = new Map([
    ["r1", "subs"],
    ["d1", "no-aplica"],
    // Un id de otra entidad que casualmente estuviera en el mapa no le da sobre: solo los recurrentes.
    ["g1", "no-aplica"],
  ]);

  it("la línea del recurrente toma el sobre de su plantilla; las demás no cambian", () => {
    const lineas = lineasDeGastoDe(items, (n) => n, sobres);
    expect(lineas.map((l) => l.categoriaId)).toEqual(["subs", "super", null, "deudas", null]);
    // Sin el mapa, todo como antes.
    expect(lineasDeGastoDe(items, (n) => n).map((l) => l.categoriaId)).toEqual([
      null,
      "super",
      null,
      "deudas",
      null,
    ]);
  });

  it("y la imputación la da por pagada con el gasto sin vínculo de ese sobre", () => {
    const { compromisos, gastos } = imputarCompromisos(
      lineasDeGastoDe(items, (n) => n, sobres),
      [{ dia: 12, valor: 6900, categoriaId: "subs", vinculoTipo: "none", vinculoId: null }],
    );
    expect(compromisos.map((c) => c.id)).toContain("sobre:subs");
    expect(gastos[0]!.compromisoId).toBe("sobre:subs");
  });
});

describe("las lecturas", () => {
  it("el sobre de cada plantilla de gasto del hogar que lo tiene", async () => {
    h.filas = [
      { id: "r1", category_id: "subs" },
      { id: "r2", category_id: null },
    ];
    expect([...(await sobresDeRecurrentes())]).toEqual([["r1", "subs"]]);
    expect(h.pedidos[0]!.filtros).toEqual([
      ["select", "id, category_id"],
      ["in", "user_id", ["u-1", "u-2"]],
      ["eq", "kind", "gasto"],
      ["not", "category_id", "is", null],
    ]);
  });

  it("los sumados activos, con su monto y su moneda", async () => {
    h.filas = [
      { id: "r1", name: "Netflix", amount: "6900", currency: "CRC ", category_id: "subs" },
    ];
    expect(await listRecurrentesSumados()).toEqual([
      { id: "r1", nombre: "Netflix", monto: 6900, moneda: "CRC", categoriaId: "subs" },
    ]);
    expect(h.pedidos[0]!.filtros).toContainEqual(["eq", "active", true]);
    expect(h.pedidos[0]!.filtros).toContainEqual(["eq", "kind", "gasto"]);
    expect(h.pedidos[0]!.filtros).toContainEqual(["not", "category_id", "is", null]);
  });

  it("si la consulta falla —o la columna todavía no existe— devuelven vacío y nada se rompe", async () => {
    h.filas = [{ id: "r1", name: "N", amount: 1, currency: "CRC", category_id: "subs" }];
    h.error = { message: 'column "category_id" does not exist' };
    expect([...(await sobresDeRecurrentes())]).toEqual([]);
    expect(await listRecurrentesSumados()).toEqual([]);
    h.error = null;
    h.lanza = true;
    expect([...(await sobresDeRecurrentes())]).toEqual([]);
    expect(await listRecurrentesSumados()).toEqual([]);
  });
});

describe("las escrituras", () => {
  it("sumar crea una plantilla de gasto, mensual, activa, con su sobre y con el hogar", async () => {
    expect(
      await crearRecurrenteSumado({
        nombre: "Netflix",
        monto: 6900,
        moneda: "CRC",
        categoriaId: "subs",
      }),
    ).toBe("nuevo-1");
    expect(h.pedidos[0]!.payload).toEqual({
      user_id: "u-1",
      household_id: "hh-1",
      created_by: "u-1",
      last_edited_by: "u-1",
      kind: "gasto",
      name: "Netflix",
      amount: 6900,
      currency: "CRC",
      frequency: "mensual",
      next_date: null,
      active: true,
      category_id: "subs",
    });
  });

  it("si la base no lo guarda, se dice", async () => {
    h.error = { message: "denegado" };
    await expect(
      crearRecurrenteSumado({ nombre: "N", monto: 1, moneda: "CRC", categoriaId: "s" }),
    ).rejects.toThrow("denegado");
  });

  it("quitar la deja inactiva —no la borra— y solo toca plantillas de gasto con sobre del hogar", async () => {
    h.filas = [{ id: "r1" }];
    expect(await quitarRecurrenteSumado("r1")).toBe(true);
    expect(h.pedidos[0]).toMatchObject({
      op: "update",
      payload: { active: false, last_edited_by: "u-1" },
    });
    expect(h.pedidos[0]!.filtros).toEqual([
      ["eq", "id", "r1"],
      ["in", "user_id", ["u-1", "u-2"]],
      ["eq", "kind", "gasto"],
      ["not", "category_id", "is", null],
      ["select", "id"],
    ]);
    h.filas = [];
    expect(await quitarRecurrenteSumado("r9")).toBe(false);
  });
});

describe("el cableado", () => {
  const leer = (r: string) => readFileSync(r, "utf8");

  it("«libre para gastar» y Recurrentes leen los mismos sobres, también el mes anterior", () => {
    const libre = leer("src/modules/financial-base/services/free-to-spend-service.ts");
    expect(libre).toContain("lineasDeGastoDe(presupuesto.items, convertir, sobreDeRecurrente)");
    expect(libre).toContain("sobresDeRecurrentes(ctx),");
    const recurrentes = leer("src/modules/financial-base/services/recurrentes-service.ts");
    expect(recurrentes).toMatch(
      /lineasDeGastoDe\(\s+presupuestoAnterior\.items,[\s\S]+?sobreDeRecurrente,\s+\)/,
    );
  });

  it("lo sumado no se vuelve a proponer", () => {
    const cargos = leer("src/modules/financial-base/services/cargos-repetidos-service.ts");
    expect(cargos).toContain("...sumados.map((s) => s.categoriaId),");
    expect(cargos).toContain("listRecurrentesSumados(ctx),");
  });

  it("la acción vuelve a detectar en el servidor, exige sobre y materializa la línea del mes", () => {
    const acciones = leer("src/modules/financial-base/api/v2-actions.ts");
    const sumar = acciones.slice(
      acciones.indexOf("export async function sumarCargoRepetidoAction"),
    );
    expect(sumar).toMatch(/const \{ cargos, moneda \} = await getCargosRepetidos\(\);/);
    expect(sumar).toContain("const cargo = cargos.find((c) => c.clave === clave);");
    expect(sumar).toContain("if (!cargo.categoriaId)");
    expect(sumar).toMatch(
      /await crearRecurrenteSumado\([\s\S]+?await syncDerivedBudget\(await userCurrentPeriod\(\)\);/,
    );
    const quitar = acciones.slice(
      acciones.indexOf("export async function quitarRecurrenteSumadoAction"),
    );
    expect(quitar).toContain('if (typeof id !== "string" || !UUID.test(id))');
    expect(quitar).toMatch(/await quitarRecurrenteSumado\(id\);[\s\S]+?await syncDerivedBudget/);
  });

  it("la pantalla: la tarjeta del mockup al final, y solo en el mes en curso", () => {
    const tarjeta = leer("src/app/(mobile)/m/components/v2/cargo-que-se-repite-v2.tsx");
    expect(tarjeta).toContain(
      'style={{ flexDirection: "row", alignItems: "center", padding: "12px 14px" }}',
    );
    expect(tarjeta).toContain('<span className="mk-bub mk-info">');
    expect(tarjeta).toContain('className="mk-pl mk-go"');
    expect(tarjeta).toContain("sumarCargoRepetidoAction(cargo.clave)");
    expect(tarjeta).toContain("quitarRecurrenteSumadoAction(s.id)");
    const pantalla = leer("src/app/(mobile)/m/components/v2/flujo-recurrentes-v2.tsx");
    expect(pantalla).toMatch(
      /<CargoQueSeRepiteV2 cargo=\{datos\.cargo\} sumados=\{datos\.sumados\} \/>\s+<\/PantallaV2>/,
    );
    const datos = leer("src/app/(mobile)/m/lib/flujo-recurrentes-datos.ts");
    expect(datos).toContain("esEnCurso ? getCargosRepetidos().catch(() => null) : null,");
    expect(datos).toContain("esEnCurso ? listRecurrentesSumados().catch(() => []) : [],");
  });
});
