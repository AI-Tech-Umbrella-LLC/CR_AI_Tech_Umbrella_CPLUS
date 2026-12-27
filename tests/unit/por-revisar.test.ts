/** Lo que comparten la bandeja de la web y la de /m (`engine/por-revisar`), y su lectura. */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import {
  AYUDA_POR_REVISAR,
  elMasReciente,
  MINIMO_PARA_LOTE,
  ofreceLote,
  losQueSalieron,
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
    expect(AYUDA_POR_REVISAR).toMatch(/desde tu teléfono.*correos de tu banco/);
  });

  it("«Del» y «Al» no se enciman: caja propia, sin el ancho mínimo que iOS le da a una fecha", () => {
    const css = readFileSync("src/app/(mobile)/m/mobile.css", "utf8");
    const regla = css.match(/\.m-shell \.m-fechas input\[type="date"\] \{[^}]+\}/)![0];
    for (const d of ["-webkit-appearance: none", "min-width: 0", "max-width: 100%", "min-height"])
      expect(regla).toContain(d);
  });
});

describe("registrar una selección", () => {
  it("va en un solo pedido, y cada uno con el sobre que ya tiene", async () => {
    const enLote = vi.fn(async (ids: string[]) => ({ hechas: ids.length, fallidas: 0 }));
    const r = await registrarSeleccion(
      ["a", "b", "c"],
      (id) => (id === "b" ? { categoryId: "s" } : undefined),
      enLote,
    );
    expect(enLote).toHaveBeenCalledExactlyOnceWith(["a", "b", "c"], { b: { categoryId: "s" } });
    expect(losQueSalieron(["a", "b", "c"], r)).toEqual(["a", "b", "c"]);
  });

  it("los que fallaron o quedaron en duda siguen a la vista; los demás no", () => {
    const r = { hechas: 2, fallidas: 0, pendientes: ["b"] };
    expect(losQueSalieron(["a", "b", "c"], r)).toEqual(["a", "c"]);
  });

  it("si algo falló y no se sabe qué, ninguno se da por hecho", () => {
    expect(losQueSalieron(["a", "b"], { hechas: 1, fallidas: 1 })).toEqual([]);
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
