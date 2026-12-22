/**
 * Piezas compartidas del bloqueo de Crecimiento y de la oferta al pagar: qué destinos de la
 * navegación piden la feature `crecimiento`, los textos por panel y la oferta un escalón arriba.
 */
import { describe, it, expect } from "vitest";
import { NAV } from "@/lib/constants/nav";
import { CONFIGURACION, NUCLEOS } from "@/lib/constants/nav-v2";
import { BLOQUEO_CRECIMIENTO } from "@/lib/planes/bloqueo-crecimiento";
import { OFERTA_AL_PAGAR, ofertaPara } from "@/lib/planes/oferta-al-pagar";
import { PLAN_RANK, type Plan } from "@/lib/plan";

describe("requiere: «crecimiento» en la navegación", () => {
  it("v1: solo los ítems del grupo Crecimiento", () => {
    const con = NAV.flatMap((g) =>
      g.items.filter((i) => i.requiere === "crecimiento").map((i) => `${g.label}/${i.id}`),
    );
    expect(con).toEqual(["Crecimiento/wealth", "Crecimiento/defense", "Crecimiento/rich-life"]);
  });

  it("v2: solo Resumen, Inversiones, Protección y Libertad de Patrimonio", () => {
    const con = NUCLEOS.flatMap((n) =>
      n.tabs.filter((t) => t.requiere === "crecimiento").map((t) => `${n.id}/${t.id}`),
    );
    expect(con).toEqual([
      "patrimonio/resumen",
      "patrimonio/inversiones",
      "patrimonio/proteccion",
      "patrimonio/libertad",
    ]);
  });

  it("Indicadores y Fondos quedan abiertos", () => {
    const tab = (nucleo: string, id: string) =>
      NUCLEOS.find((n) => n.id === nucleo)?.tabs.find((t) => t.id === id);
    expect(tab("hoy", "indicadores")).toBeDefined();
    expect(tab("hoy", "indicadores")?.requiere).toBeUndefined();
    expect(tab("planes", "fondos")?.requiere).toBeUndefined();
    expect(CONFIGURACION.some((p) => p.requiere)).toBe(false);
  });
});

describe("textos del bloqueo de Crecimiento", () => {
  it("cada panel tiene nombre, para qué sirve y tres beneficios", () => {
    expect(Object.keys(BLOQUEO_CRECIMIENTO).sort()).toEqual([
      "defensa",
      "inversiones",
      "libertad",
      "patrimonio",
    ]);
    for (const b of Object.values(BLOQUEO_CRECIMIENTO)) {
      expect(b.nombre).not.toBe("");
      expect(b.para).not.toBe("");
      expect(b.beneficios).toHaveLength(3);
    }
  });
});

describe("ofertaPara", () => {
  it("un escalón arriba solo en Essential y Essential+", () => {
    const esperado: Record<Plan, Plan | null> = {
      ninguno: null,
      esencial: null,
      pro: null,
      max: null,
      ess: "essplus",
      essplus: "progrupo",
      progrupo: null,
      wealth: null,
    };
    for (const p of Object.keys(PLAN_RANK) as Plan[]) expect(ofertaPara(p), p).toBe(esperado[p]);
  });

  it("toda oferta es una subida y tiene sus textos", () => {
    for (const p of Object.keys(PLAN_RANK) as Plan[]) {
      const o = ofertaPara(p);
      if (!o) continue;
      expect(PLAN_RANK[o]).toBeGreaterThan(PLAN_RANK[p]);
      expect(OFERTA_AL_PAGAR[o].titulo).not.toBe("");
      expect(OFERTA_AL_PAGAR[o].bajada).not.toBe("");
      expect(OFERTA_AL_PAGAR[o].beneficios.length).toBeGreaterThan(0);
    }
  });
});
