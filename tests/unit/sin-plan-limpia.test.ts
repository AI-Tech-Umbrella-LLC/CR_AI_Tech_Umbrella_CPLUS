/**
 * «Tu cuenta» sin plan es la primera pantalla de una cuenta nueva (y la del revisor de Apple).
 * Nada se le encima: la barra de Términos va al pie, sin el aviso del ritmo ni botones que el
 * muro de plan devuelve a la misma pantalla.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const leer = (p: string) => readFileSync(`src/app/(mobile)/m/${p}`, "utf8");

describe("/m/sin-plan, despejada", () => {
  it("la barra de Términos va al pie y la página le deja su lugar", () => {
    expect(leer("(app)/sin-plan/page.tsx")).toContain("data-sin-plan");
    const css = leer("legal-movil.css");
    expect(css).toMatch(/body:has\(\[data-sin-plan\]\) \.legal-accept-bar \{\s*bottom: 0;/);
    expect(css).toMatch(/\.m-scroll\[data-sin-plan\] \{\s*padding-bottom:/);
  });

  it("sin plan no se pregunta por los gastos de hoy", () => {
    expect(leer("components/armazon-app.tsx")).toContain(
      "{sinPlan ? null : <MobileRhythmNudge />}",
    );
    expect(leer("(app)/layout.tsx")).toContain('sinPlan = plan === "ninguno"');
  });

  it("la cabecera no ofrece Asesor, campana ni menú", () => {
    expect(leer("(app)/sin-plan/page.tsx")).toContain("acciones={false}");
  });
});
