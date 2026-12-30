/** El gráfico con scrub de `/m` separa los puntos por fecha. Datos sintéticos. */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  ...(await import("../stubs/ganchos")).ganchos,
}));

import { MScrubChart } from "@/app/(mobile)/m/components/m-scrub-chart";
import { buscar, dibujar, reiniciar } from "../stubs/ganchos";

const punto = (fecha: string, value: number) => ({ fecha, label: fecha, value });
/** La x de cada punto, leída de la línea dibujada. */
function equis(fechas: string[]): number[] {
  const grafico = dibujar(MScrubChart, {
    points: fechas.map((f, i) => punto(f, 100 + i)),
    currency: "USD",
  });
  const [linea] = buscar(grafico, (n) => n.type === "path" && n.props.fill === "none");
  return [...String(linea!.props.d).matchAll(/[ML]([\d.]+) /g)].map((m) => Number(m[1]));
}

beforeEach(() => reiniciar());

describe("la distancia entre dos puntos", () => {
  it("es la de sus fechas: un año pesa más que una semana", () => {
    const [a, b, c] = equis(["2025-01-01", "2026-01-01", "2026-01-08"]) as [number, number, number];
    expect((b - a) / (c - b)).toBeCloseTo(365 / 7, 0);
  });

  it("los extremos no se mueven: la línea ocupa el mismo ancho", () => {
    const xs = equis(["2025-01-01", "2025-01-03", "2026-01-08"]);
    expect([xs[0], xs.at(-1)]).toEqual([8, 312]);
  });

  it("con fechas parejas queda igual que siempre", () => {
    expect(equis(["2026-01-01", "2026-01-02", "2026-01-03"])).toEqual([8, 160, 312]);
  });

  it("todas del mismo día: se reparten por orden, sin romper la línea", () => {
    expect(equis(["2026-01-01", "2026-01-01", "2026-01-01"])).toEqual([8, 160, 312]);
  });
});
