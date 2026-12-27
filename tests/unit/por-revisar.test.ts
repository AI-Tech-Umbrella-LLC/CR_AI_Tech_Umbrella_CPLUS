/** Lo que comparten la bandeja de la web y la de /m (`engine/por-revisar`), y su lectura. */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import {
  AYUDA_POR_REVISAR,
  elMasReciente,
  MINIMO_PARA_LOTE,
  ofreceLote,
  registrarSeleccion,
} from "@/modules/financial-base/engine/por-revisar";

describe("las fechas y la selección múltiple", () => {
  it("aparecen recién con cinco pagos", () => {
    expect([0, 1, 4, 5, 60].map(ofreceLote)).toEqual([false, false, false, true, true]);
    expect(MINIMO_PARA_LOTE).toBe(5);
  });

  it("las dos bandejas usan el mismo número y la misma ayuda, cierta para Apple Pay y correo", () => {
    for (const ruta of [
      "src/app/(mobile)/m/(app)/transacciones/revision-inbox.tsx",
      "src/modules/financial-base/components/v2/por-revisar-card.tsx",
    ]) {
      const src = readFileSync(ruta, "utf8");
      expect(src).toContain("ofreceLote(");
      expect(src).toContain("AYUDA_POR_REVISAR");
      expect(src).not.toMatch(/"[^"\n]*[Pp]ropuesta[^"\n]* [^"\n]*"/);
      expect(src).toContain("Elegí el sobre antes de confirmar.");
    }
    expect(AYUDA_POR_REVISAR).toMatch(/Apple Pay.*correos de tu banco/);
  });

  it("«Del» y «Al» no se enciman: caja propia, sin el ancho mínimo que iOS le da a una fecha", () => {
    const css = readFileSync("src/app/(mobile)/m/mobile.css", "utf8");
    const regla = css.match(/\.m-shell \.m-fechas input\[type="date"\] \{[^}]+\}/)![0];
    for (const d of ["-webkit-appearance: none", "min-width: 0", "max-width: 100%", "min-height"])
      expect(regla).toContain(d);
  });
});

describe("registrar una selección", () => {
  it("el que ya tiene sobre va con el suyo; los demás, en el lote", async () => {
    const confirmar = vi.fn(async () => ({ ok: true }));
    const enLote = vi.fn(async (ids: string[]) => ({ hechas: ids.length, fallidas: 0 }));
    const r = await registrarSeleccion(
      ["a", "b", "c"],
      (id) => (id === "b" ? { categoryId: "s" } : undefined),
      confirmar,
      enLote,
    );
    expect(confirmar).toHaveBeenCalledExactlyOnceWith("b", { categoryId: "s" });
    expect(enLote).toHaveBeenCalledExactlyOnceWith(["a", "c"]);
    expect(r).toEqual({ hechas: 3, fallidas: 0, hechos: ["b", "a", "c"] });
  });

  it("uno que se corta no esconde a los que ya quedaron", async () => {
    const r = await registrarSeleccion(
      ["a", "b", "c"],
      () => ({}),
      async (id) => {
        if (id === "b") throw new Error("red");
        return { ok: true };
      },
      async () => ({ hechas: 0, fallidas: 0 }),
    );
    expect(r).toEqual({ hechas: 2, fallidas: 1, hechos: ["a", "c"] });
  });

  it("si algo del lote falla, ninguno de esos se da por hecho: siguen a la vista", async () => {
    const r = await registrarSeleccion(
      ["a", "b", "c"],
      (id) => (id === "a" ? {} : undefined),
      async () => ({ ok: false }),
      async () => ({ hechas: 1, fallidas: 1 }),
    );
    expect(r).toEqual({ hechas: 1, fallidas: 2, hechos: [] });
  });
});

describe("el aviso del panel de la web", () => {
  const p = (merchant: string, occurredOn: string, creado: string) => ({
    merchant,
    occurredOn,
    creado,
    currency: "CRC",
  });

  it("muestra el más reciente de las dos listas; sin pagos, nada", () => {
    expect(elMasReciente({ proposals: [], sinMonto: [] })).toBeNull();
    const pagos = {
      proposals: [
        { ...p("viejo", "2026-12-10", "2026-12-18T10:00:00Z"), amount: 1, kind: "gasto" as const },
        { ...p("hoy", "2026-12-18", "2026-12-18T10:00:00Z"), amount: 2, kind: "gasto" as const },
      ],
      sinMonto: [p("hoy, después", "2026-12-18", "2026-12-18T11:00:00Z")],
    };
    expect(elMasReciente(pagos)).toMatchObject({ merchant: "hoy, después", amount: null });
    expect(elMasReciente({ ...pagos, sinMonto: [] })).toMatchObject({ merchant: "hoy", amount: 2 });
  });

  it("está en el panel con datos y sin datos, con una sola lectura, y lleva a su tarjeta", () => {
    const panel = readFileSync("src/app/(dashboard)/dashboard/page.tsx", "utf8");
    expect(panel.match(/<PagosPorRevisarAviso /g)).toHaveLength(2);
    expect(panel.match(/leerPagosPorRevisar\(\)/g)).toHaveLength(1);
    const transacciones = readFileSync("src/app/(dashboard)/transacciones/page.tsx", "utf8");
    expect(transacciones).toContain("id={ANCLA_POR_REVISAR}");
  });
});
