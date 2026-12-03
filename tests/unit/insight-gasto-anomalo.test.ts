/**
 * El gasto fuera de lo normal en la campana. El motor que detecta las anomalías se prueba en
 * `comercios-anomalias.test.ts`; acá va lo que decide el detector de insights: cuáles llegan a la
 * campana, cómo se dicen y con qué clave se reconcilian.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  detectGastoAnomalo,
  KINDS_DETECTORES,
  MAX_ANOMALIAS_EN_CAMPANA,
  type AnomaliaParaInsight,
} from "@/lib/insights/detectors";
import { suggestedAction } from "@/lib/insights/actions";
import { INSIGHT_RELATED_KINDS } from "@/lib/insights/types";

const cat = (id: string, nombre: string, valor: number, promedio: number): AnomaliaParaInsight => ({
  tipo: "categoria",
  categoriaId: id,
  categoriaNombre: nombre,
  valor,
  promedio,
  veces: valor / promedio,
});
const mov = (
  id: string,
  nombre: string,
  valor: number,
  media: number,
  comercio: string | null = null,
): AnomaliaParaInsight => ({
  tipo: "movimiento",
  categoriaId: id,
  categoriaNombre: nombre,
  valor,
  media,
  veces: valor / media,
  comercio,
});
const correr = (anomalias: AnomaliaParaInsight[], mes = "2026-12") =>
  detectGastoAnomalo({ mes, anomalias, currency: "CRC" });

describe("qué llega a la campana", () => {
  it("sin anomalías no dice nada", () => {
    expect(correr([])).toEqual([]);
  });

  it("una categoría anómala: observación, con su clave del mes", () => {
    const [i] = correr([cat("c-res", "Restaurantes", 246_000, 150_000)]);
    expect(i).toMatchObject({
      kind: "gasto_fuera_de_lo_normal",
      severity: "observar",
      relatedKind: "category",
      relatedId: "anomalia:2026-12:c-res",
      metric: 246_000,
      title: "Restaurantes va por encima de lo normal",
    });
    expect(i!.body).toContain("1,6 veces tu promedio de los últimos tres meses");
    expect(i!.body).toMatch(/246[.\s]000/);
    expect(i!.body).toMatch(/150[.\s]000/);
  });

  it("un movimiento anómalo nombra el comercio si lo hay", () => {
    const [con] = correr([mov("c-ropa", "Ropa", 180_000, 62_000, "Zara")]);
    expect(con!.title).toBe("Un gasto en Ropa se salió de lo normal");
    expect(con!.body.startsWith("Zara: ")).toBe(true);
    expect(con!.body).toContain("2,9 veces lo que solés gastar por movimiento en Ropa");
    const [sin] = correr([mov("c-ropa", "Ropa", 180_000, 62_000)]);
    expect(sin!.body.startsWith("Zara")).toBe(false);
  });

  it("una por categoría: el movimiento y su categoría son la misma historia, y gana la categoría", () => {
    const r = correr([
      mov("c-sup", "Supermercado", 400_000, 20_000, "PriceSmart"),
      cat("c-sup", "Supermercado", 520_000, 100_000),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]!.title).toBe("Supermercado va por encima de lo normal");
  });

  it(`dos como máximo, las primeras (vienen ordenadas por exceso)`, () => {
    expect(MAX_ANOMALIAS_EN_CAMPANA).toBe(2);
    const r = correr([
      cat("a", "Regalos", 385_000, 30_000),
      cat("b", "Viajes", 320_000, 90_000),
      cat("c", "Restaurantes", 246_000, 150_000),
    ]);
    expect(r.map((i) => i.relatedId)).toEqual(["anomalia:2026-12:a", "anomalia:2026-12:b"]);
  });

  it("el orden de llegada manda aunque la categoría se complete después", () => {
    // «a» llega primero como movimiento y después como categoría: conserva su PRIMER puesto.
    const r = correr([
      mov("a", "Ropa", 180_000, 62_000),
      cat("b", "Viajes", 320_000, 90_000),
      cat("a", "Ropa", 200_000, 80_000),
    ]);
    expect(r.map((i) => i.relatedId)).toEqual(["anomalia:2026-12:a", "anomalia:2026-12:b"]);
    expect(r[0]!.title).toBe("Ropa va por encima de lo normal");
  });

  it("de 10 veces en adelante el múltiplo va entero", () => {
    const [i] = correr([cat("a", "Regalos", 385_000, 30_000)]);
    expect(i!.body).toContain("13 veces tu promedio");
  });

  it("habla de vos y no alarma", () => {
    for (const i of correr([
      cat("a", "Regalos", 385_000, 30_000),
      mov("b", "Ropa", 180_000, 62_000),
    ])) {
      expect(i.body).not.toMatch(/\b(tienes|puedes|debes|usted|cuidado|alerta|peligro)\b/i);
      expect(i.severity).toBe("observar");
    }
  });
});

describe("se resuelve sola", () => {
  it("la clave lleva el mes: la de diciembre no es la de enero", () => {
    const dic = correr([cat("c", "Restaurantes", 246_000, 150_000)], "2026-12")[0]!.relatedId;
    const ene = correr([cat("c", "Restaurantes", 246_000, 150_000)], "2027-01")[0]!.relatedId;
    expect(dic).not.toBe(ene);
  });

  it("cuando deja de ser anómalo el detector ya no la emite (syncInsights la marca resuelta)", () => {
    expect(correr([cat("c", "Restaurantes", 246_000, 150_000)])).toHaveLength(1);
    expect(correr([])).toHaveLength(0);
  });
});

describe("está registrado donde tiene que estar", () => {
  it("cuenta para la frescura de los detectores", () => {
    expect(KINDS_DETECTORES).toContain("gasto_fuera_de_lo_normal");
  });

  it("tiene su acción sugerida, y lleva a Gastos", () => {
    expect(suggestedAction("gasto_fuera_de_lo_normal")).toEqual({
      label: "revisar los movimientos de esa categoría",
      route: "/gastos",
    });
  });

  it("usa un `related_kind` que la base acepta (si no, el upsert entero se cae)", () => {
    const [i] = correr([cat("c", "Restaurantes", 246_000, 150_000)]);
    expect(INSIGHT_RELATED_KINDS).toContain(i!.relatedKind);
  });

  it("la pasada de insights lo corre, best-effort y con el contexto del usuario", () => {
    const src = readFileSync("src/lib/insights/insights-service.ts", "utf8");
    const bloque = src.slice(src.indexOf("// ── Gasto fuera de lo normal ──"));
    expect(bloque).toContain("await getAnaliticaDeGasto(ctx)");
    expect(bloque).toContain("detectGastoAnomalo({");
    expect(bloque.slice(0, bloque.indexOf("// best-effort.") + 20)).toMatch(
      /try \{[\s\S]*\} catch \{/,
    );
  });
});
