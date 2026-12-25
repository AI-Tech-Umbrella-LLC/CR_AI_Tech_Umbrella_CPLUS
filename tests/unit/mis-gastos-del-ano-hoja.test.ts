/**
 * «Mis gastos del año» en Planes · Fondos: la píldora, la hoja y su cableado.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const hoja = leer("src/app/(mobile)/m/components/v2/mis-gastos-del-ano-v2.tsx");
const pantalla = leer("src/app/(mobile)/m/components/v2/planes-fondos-v2.tsx");
const datos = leer("src/app/(mobile)/m/lib/planes-fondos-datos.ts");

describe("la píldora y la hoja", () => {
  it("la píldora va junto a «Administrar fondos», que se queda", () => {
    expect(pantalla).toContain("<MisGastosDelAnoV2");
    expect(pantalla).toContain("Administrar fondos");
    expect(pantalla.indexOf("<MisGastosDelAnoV2")).toBeLessThan(
      pantalla.indexOf("Administrar fondos"),
    );
    // La pantalla sigue siendo de servidor: la hoja es la única parte de cliente.
    expect(pantalla).not.toContain('"use client"');
    expect(hoja).toContain('"use client"');
  });
  it("es la hoja del mockup, con su «?» y el total por mes", () => {
    expect(hoja).toContain("<HojaV2");
    expect(hoja).toContain("<AyudaV2");
    expect(hoja).toContain("useAvisoV2()");
    expect(hoja).toContain("Apartá ");
    expect(hoja).toContain("por mes");
    expect(hoja).toContain("Ya lo tenés");
  });
  it("cada campo lleva su etiqueta y los errores se anuncian", () => {
    expect(hoja).toContain('className="mk-fld"');
    expect(hoja).toContain("aria-label={`Mes de ${nombre}`}");
    expect(hoja).toContain('role="alert"');
  });
  it("sin colores ni estilos nuevos", () => {
    expect(hoja).not.toMatch(/#[0-9a-f]{3,6}\b/i);
    expect(hoja).not.toContain("var(--");
    expect(hoja).not.toMatch(/className="[^"]*mkv-(?!ayuda)/);
  });
});

describe("guardar", () => {
  it("un addGoalAction por fila, uno detrás de otro, y refresca al terminar", () => {
    expect(hoja).toContain("for (const [i, p] of marcadas.entries())");
    expect(hoja).toContain("await addGoalAction(v.carga)");
    expect(hoja).toContain("router.refresh()");
  });
  it("no mueve plata: ni aportes ni transacciones", () => {
    expect(hoja).not.toMatch(/Contribution(Action)?\(/);
    expect(hoja).not.toMatch(/[Tt]ransaction/);
  });
  it("lo que ya se creó no se vuelve a crear al reintentar", () => {
    expect(hoja).toContain("setCreados(");
    expect(hoja).toContain("const existentes = [...nombresDeFondos, ...creados]");
  });
});

describe("los datos", () => {
  it("la moneda y los nombres salen de lo que la pantalla ya carga", () => {
    expect(datos).toContain("moneda,");
    expect(datos).toContain("nombresDeFondos: fondos.map((g) => g.name)");
    // Ninguna consulta nueva: los mismos tres pedidos de siempre.
    expect(datos).toContain(`const [plan, resumen, hoyISO] = await Promise.all([
    getDefenseFundsReport(),
    getControlSummary(),
    userToday(),
  ]);`);
  });
});
