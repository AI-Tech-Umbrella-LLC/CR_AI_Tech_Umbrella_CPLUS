/**
 * M4 · El paywall de la app con los planes nuevos (puro, sin IO):
 *
 *  1. Qué oferta se usa: con la bandera, `tiers_v2` (o la actual si RevenueCat no la tiene);
 *     sin la bandera, la actual. El plan que la persona ya paga se suma aunque esté en otra.
 *  2. Nunca se mezclan planes anteriores y nuevos: solo los en venta, más el plan actual.
 *  3. El resumen de cada plan nuevo (cuentas, consultas y escaneos) sale del contrato.
 *  4. La oferta al pagar: Essential → Essential+, Essential+ → Pro, del mismo período.
 */
import { describe, it, expect } from "vitest";
import {
  agruparPorPlan,
  paquetesDeLaOferta,
  tarjetasDelPeriodo,
  OFERTA_TIERS_V2,
  type OfertasDeTienda,
} from "@/lib/billing/store-offerings";
import {
  beneficiosSinResumen,
  renglonesDelPlan,
  resumenDelPlan,
  tarjetaOfrecida,
} from "@/lib/billing/paywall-planes";
import { PLAN_BENEFITS, planesEnVenta } from "@/lib/plan";

type Paq = { identifier: string; product: { identifier: string; price: number } };
const paq = (id: string, price = 1): Paq => ({
  identifier: `p-${id}`,
  product: { identifier: id, price },
});

const ANTERIORES = [
  paq("cartera_esencial_mensual"),
  paq("cartera_proplus_mensual"),
  paq("cartera_maxplus_mensual"),
  paq("cartera_proplus_anual"),
];
const NUEVOS = [
  paq("cartera_ess_mensual", 14.99),
  paq("cartera_ess_anual", 149.99),
  paq("cartera_essplus_mensual", 24.99),
  paq("cartera_essplus_anual", 249.99),
  paq("cartera_progrupo_mensual", 99.99),
  paq("cartera_progrupo_anual", 799.99),
  paq("cartera_wealth_mensual", 169.99),
  paq("cartera_wealth_anual", 999.99),
];

function ofertas(conV2 = true): OfertasDeTienda<Paq> {
  const current = { identifier: "default", availablePackages: ANTERIORES };
  return {
    current,
    all: {
      default: current,
      ...(conV2
        ? { [OFERTA_TIERS_V2]: { identifier: OFERTA_TIERS_V2, availablePackages: NUEVOS } }
        : {}),
    },
  };
}

const ids = (ps: readonly Paq[]) => ps.map((p) => p.product.identifier);
const planes = (grupos: { plan: string }[]) => grupos.map((g) => g.plan);

describe("paquetesDeLaOferta", () => {
  it("sin la bandera: la oferta actual, como siempre", () => {
    expect(ids(paquetesDeLaOferta(ofertas(), false))).toEqual(ids(ANTERIORES));
  });

  it("con la bandera: la oferta tiers_v2", () => {
    expect(ids(paquetesDeLaOferta(ofertas(), true))).toEqual(ids(NUEVOS));
  });

  it("con la bandera y sin tiers_v2 en RevenueCat: la actual", () => {
    expect(ids(paquetesDeLaOferta(ofertas(false), true))).toEqual(ids(ANTERIORES));
  });

  it("cambio de plan desde Pro+ (anterior) con la bandera: suma los paquetes de Pro+", () => {
    const out = ids(paquetesDeLaOferta(ofertas(), true, "pro"));
    expect(out).toEqual([...ids(NUEVOS), "cartera_proplus_mensual", "cartera_proplus_anual"]);
  });

  it("si el plan actual ya está en la oferta, no se duplica nada", () => {
    expect(ids(paquetesDeLaOferta(ofertas(), true, "essplus"))).toEqual(ids(NUEVOS));
  });

  it("sin ofertas: vacío", () => {
    expect(paquetesDeLaOferta({ current: null }, true, "pro")).toEqual([]);
  });
});

describe("agruparPorPlan · nunca se mezclan planes anteriores y nuevos", () => {
  const mezclados = [...ANTERIORES, ...NUEVOS];

  it("bandera apagada: solo los anteriores, aunque la oferta traiga nuevos", () => {
    expect(planes(agruparPorPlan(mezclados, { enVenta: planesEnVenta(false) }))).toEqual([
      "esencial",
      "pro",
      "max",
    ]);
  });

  it("bandera encendida: solo Essential, Essential+, Pro y Max", () => {
    expect(planes(agruparPorPlan(mezclados, { enVenta: planesEnVenta(true) }))).toEqual([
      "ess",
      "essplus",
      "progrupo",
      "wealth",
    ]);
  });

  it("el plan que la persona ya paga se muestra aunque ya no esté en venta", () => {
    expect(
      planes(agruparPorPlan(mezclados, { enVenta: planesEnVenta(true), conservar: "pro" })),
    ).toEqual(["ess", "essplus", "pro", "progrupo", "wealth"]);
  });

  it("sin filtro: todo lo nuestro, como antes", () => {
    expect(planes(agruparPorPlan(mezclados))).toEqual([
      "ess",
      "essplus",
      "esencial",
      "pro",
      "max",
      "progrupo",
      "wealth",
    ]);
  });

  it("Play: cartera_essplus:anual cae en el anual de Essential+", () => {
    const [g] = agruparPorPlan([paq("cartera_essplus:mensual"), paq("cartera_essplus:anual")], {
      enVenta: planesEnVenta(true),
    });
    expect(g?.plan).toBe("essplus");
    expect(g?.anual?.product.identifier).toBe("cartera_essplus:anual");
    expect(g?.mensual?.product.identifier).toBe("cartera_essplus:mensual");
  });
});

describe("resumenDelPlan", () => {
  it("planes nuevos: cuentas, consultas y escaneos del contrato", () => {
    expect(resumenDelPlan("ess")).toEqual([
      "Hasta 2 cuentas",
      "Unas 90 consultas al mes",
      "150 escaneos de recibos al mes para todo el hogar",
    ]);
    expect(resumenDelPlan("progrupo")).toEqual([
      "Hasta 6 cuentas",
      "Unas 300 consultas al mes",
      "400 escaneos de recibos al mes para todo el hogar",
    ]);
    expect(resumenDelPlan("wealth")).toEqual([
      "Hasta 6 cuentas",
      "Unas 600 consultas al mes",
      "1000 escaneos de recibos al mes para todo el hogar",
    ]);
  });

  it("planes anteriores: sin resumen, la tarjeta queda como siempre", () => {
    expect(resumenDelPlan("esencial")).toEqual([]);
    expect(resumenDelPlan("pro")).toEqual([]);
    expect(resumenDelPlan("max")).toEqual([]);
  });
});

describe("beneficiosSinResumen", () => {
  it("planes nuevos: no repiten las cuentas ni los escaneos del resumen", () => {
    for (const plan of planesEnVenta(true)) {
      const suma = beneficiosSinResumen(plan);
      expect(suma.length).toBeGreaterThan(0);
      expect(suma.join("|")).not.toMatch(/cuentas|escaneos/);
    }
    expect(beneficiosSinResumen("essplus")).toEqual(["Todo lo de Essential"]);
  });

  it("planes anteriores: los suyos, completos", () => {
    expect(beneficiosSinResumen("max")).toEqual(PLAN_BENEFITS.max);
  });
});

describe("renglonesDelPlan", () => {
  it("cada plan en venta dice algo distinto: Max no repite lo de Pro", () => {
    const todos = planesEnVenta(true).map((p) => renglonesDelPlan(p).join("|"));
    expect(new Set(todos).size).toBe(todos.length);
    expect(renglonesDelPlan("wealth")).toEqual([
      "Unas 600 consultas y 1000 recibos al mes",
      "Todo lo de Pro, con Crecimiento incluido",
    ]);
  });
});

describe("la tienda todavía no trae Max", () => {
  const sinMax = NUEVOS.filter((p) => !p.product.identifier.includes("wealth"));
  const tarjetas = (paquetes: Paq[], periodo: "mensual" | "anual") =>
    tarjetasDelPeriodo(agruparPorPlan(paquetes, { enVenta: planesEnVenta(true) }), periodo);

  it.each(["mensual", "anual"] as const)("%s: tres tarjetas, ninguna vacía", (periodo) => {
    const ts = tarjetas(sinMax, periodo);
    expect(planes(ts)).toEqual(["ess", "essplus", "progrupo"]);
    for (const t of ts) expect(t.paquete.product.price).toBeGreaterThan(0);
  });

  it("si trae solo Max mensual, la tarjeta sale en mensual y no en anual", () => {
    const soloMensual = [...sinMax, paq("cartera_wealth_mensual", 169.99)];
    expect(planes(tarjetas(soloMensual, "mensual"))).toContain("wealth");
    expect(planes(tarjetas(soloMensual, "anual"))).not.toContain("wealth");
  });

  it("la oferta al pagar sigue igual sin Max", () => {
    const ts = tarjetas(sinMax, "mensual");
    expect(tarjetaOfrecida("ess", ts)?.plan).toBe("essplus");
    expect(tarjetaOfrecida("essplus", ts)?.plan).toBe("progrupo");
  });

  it("con Max, las cuatro en los dos períodos", () => {
    for (const periodo of ["mensual", "anual"] as const) {
      expect(planes(tarjetas(NUEVOS, periodo))).toEqual([...planesEnVenta(true)]);
    }
  });
});

describe("tarjetaOfrecida · la oferta al pagar", () => {
  const grupos = agruparPorPlan(NUEVOS, { enVenta: planesEnVenta(true) });

  it("Essential → Essential+ del mismo período", () => {
    const anual = tarjetasDelPeriodo(grupos, "anual");
    expect(tarjetaOfrecida("ess", anual)?.paquete.product.identifier).toBe("cartera_essplus_anual");
  });

  it("Essential+ → Pro", () => {
    const mensual = tarjetasDelPeriodo(grupos, "mensual");
    expect(tarjetaOfrecida("essplus", mensual)?.plan).toBe("progrupo");
  });

  it("Pro, Max y los planes anteriores no tienen oferta", () => {
    const mensual = tarjetasDelPeriodo(grupos, "mensual");
    expect(tarjetaOfrecida("progrupo", mensual)).toBeNull();
    expect(tarjetaOfrecida("wealth", mensual)).toBeNull();
    expect(tarjetaOfrecida("esencial", mensual)).toBeNull();
  });

  it("si la tienda no trae el plan ofrecido, no hay oferta", () => {
    const soloEss = tarjetasDelPeriodo(
      agruparPorPlan([paq("cartera_ess_mensual")], { enVenta: planesEnVenta(true) }),
      "mensual",
    );
    expect(tarjetaOfrecida("ess", soloEss)).toBeNull();
  });
});
