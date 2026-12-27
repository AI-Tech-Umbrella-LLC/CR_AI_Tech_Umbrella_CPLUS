/**
 * Lo que dicen el chip de Hoy y la hoja del mes: plurales, tono y accesibilidad del marcado.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { calcularConstancia, primeroDeMes } from "@/lib/constancia/motor";

import { constanciaV2 } from "../../src/app/(mobile)/m/lib/constancia-v2";

// La hoja va por portal: acá se pinta en el lugar, con lo que lleve adentro.
vi.mock("../../src/app/(mobile)/m/components/v2/hoja-v2", () => ({
  HojaV2: ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
    <section aria-label={titulo}>{children}</section>
  ),
}));

const vm = (hoy: string, dias: string[], meses = 1) =>
  constanciaV2(calcularConstancia({ hoy, desde: primeroDeMes(hoy, meses), dias }).constancia);
const dic = (...ds: number[]) => ds.map((d) => `2026-12-${String(d).padStart(2, "0")}`);

/** Todo lo que lee la persona, en una sola cadena. */
const textos = (v: ReturnType<typeof vm>) =>
  [v.chip.etiqueta, v.titular, v.hoy, v.comodines, v.ayuda, ...v.leyenda.map((l) => l.texto)].join(
    " ",
  );

describe("los textos", () => {
  it("días seguidos, en singular y en plural", () => {
    expect(vm("2026-12-10", dic(10))).toMatchObject({
      titular: "1 día seguido",
      chip: { numero: "1", unidad: "día" },
      hoy: "Hoy ya cuenta.",
    });
    expect(vm("2026-12-10", dic(8, 9))).toMatchObject({
      titular: "2 días seguidos",
      chip: { numero: "2", unidad: "días", etiqueta: "2 días seguidos, ver el mes" },
      hoy: "Hoy se suma cuando registrás un movimiento.",
    });
  });

  it("los comodines que quedan: dos, uno y ninguno", () => {
    expect(vm("2026-12-10", dic(9, 10)).comodines).toBe("Te quedan 2 comodines en diciembre.");
    expect(vm("2026-12-10", dic(7, 9, 10)).comodines).toBe("Te queda 1 comodín en diciembre.");
    expect(vm("2026-12-10", dic(5, 7, 9, 10)).comodines).toBe(
      "Ya usaste los 2 comodines de diciembre.",
    );
  });

  it("en cero dice lo mismo a quien empieza y a quien vuelve, sin hablar de lo que pasó", () => {
    const nueva = vm("2026-12-20", []);
    const vuelve = vm("2026-12-20", dic(1, 2, 3, 4, 5));
    for (const v of [nueva, vuelve]) {
      expect(v.chip.numero).toBeNull();
      expect(v.titular).toBe("Empezás a contar con tu próximo registro");
      expect(v.hoy).toBeNull();
    }
  });

  it("ningún texto habla de perder, fallar ni de rachas", () => {
    for (const v of [
      vm("2026-12-20", []),
      vm("2026-12-20", dic(1, 2, 3)),
      vm("2026-12-20", dic(17, 18, 19, 20)),
      vm("2026-12-20", dic(12, 14, 16, 17, 18, 19)),
    ]) {
      expect(textos(v)).not.toMatch(/perd|racha|fall|cort|olvid|romp|cuidado|[!¡]/i);
    }
  });

  it("una cuenta que pasa lo leído dice «más de un año»", () => {
    const dias = Array.from({ length: 400 }, (_, i) =>
      new Date(Date.UTC(2026, 11, 20 - i)).toISOString().slice(0, 10),
    );
    const v = vm("2026-12-20", dias, 12);
    expect(v.titular).toBe("Más de un año seguido");
    expect(v.chip).toMatchObject({ numero: "+1 año" });
  });
});

describe("el mes", () => {
  const v = vm("2026-12-10", dic(5, 6, 8, 9));

  it("empieza en lunes: diciembre de 2026 arranca un martes, y febrero de 2027 un lunes", () => {
    expect(v.vaciosAntes).toBe(1);
    expect(vm("2027-02-01", []).vaciosAntes).toBe(0);
    expect(vm("2026-11-01", []).vaciosAntes).toBe(6); // domingo
  });

  it("cada día dice su estado con palabras", () => {
    const de = (d: number) => v.dias[d - 1]!.etiqueta;
    expect(de(4)).toBe("4 de diciembre");
    expect(de(6)).toBe("6 de diciembre, al día");
    expect(de(7)).toBe("7 de diciembre, comodín");
    expect(de(10)).toBe("10 de diciembre, hoy, todavía sin registro");
    expect(de(11)).toBe("11 de diciembre");
  });

  it("la leyenda solo explica lo que se ve", () => {
    expect(v.leyenda.map((l) => l.texto)).toEqual(["Al día", "Comodín", "Hoy"]);
    // Con hoy ya contado, el anillo sigue ahí: también se explica.
    expect(vm("2026-12-10", dic(10)).leyenda.map((l) => l.texto)).toEqual(["Al día", "Hoy"]);
  });
});

describe("el chip", () => {
  it("es un botón con nombre que abre una hoja; el nombre empieza con lo que se ve", async () => {
    const { ChipDeConstanciaV2 } =
      await import("../../src/app/(mobile)/m/components/v2/constancia-v2");
    const html = renderToStaticMarkup(<ChipDeConstanciaV2 vm={vm("2026-12-10", dic(8, 9))} />);
    expect(html).toMatch(/<button type="button"[^>]*aria-label="2 días seguidos, ver el mes"/);
    expect(html).toContain('aria-haspopup="dialog"');
    // El mes no se arma hasta el primer toque.
    expect(html).not.toContain("data-dia=");
  });

  it("en cero es solo el ícono, con su nombre", async () => {
    const { ChipDeConstanciaV2 } =
      await import("../../src/app/(mobile)/m/components/v2/constancia-v2");
    const html = renderToStaticMarkup(<ChipDeConstanciaV2 vm={vm("2026-12-10", [])} />);
    expect(html).toContain('aria-label="Tu constancia, ver el mes"');
    expect(html).not.toMatch(/>0</);
  });
});
