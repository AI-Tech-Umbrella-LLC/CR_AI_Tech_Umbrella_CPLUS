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
    for (const p of ["elegir-plan-v2", "primera-vez-v2"])
      expect(leer(`components/v2/${p}.tsx`)).toContain("data-sin-plan");
    const css = leer("legal-movil.css");
    expect(css).toMatch(/body:has\(\[data-sin-plan\]\) \.legal-accept-bar \{\s*bottom: 0;/);
    const v2 = leer("mockup-v2-vivo.css");
    expect(v2).toMatch(
      /legal-accept-bar\) \.m-shell \[data-primera-vez\] > \.mk-sc \{\s*padding-bottom:/,
    );
    expect(v2).toMatch(/legal-accept-bar\) \.m-shell \.mkv-pie-plan \{\s*padding-bottom:/);
  });

  it("sin plan no se pregunta por los gastos de hoy", () => {
    expect(leer("components/armazon-app.tsx")).toContain(
      "{sinPlan ? null : <MobileRhythmNudge />}",
    );
    expect(leer("(app)/layout.tsx")).toContain('sinPlan = plan === "ninguno"');
  });

  it("la cabecera no ofrece Asesor, campana ni menú", () => {
    expect(leer("(app)/sin-plan/page.tsx")).not.toContain("MobileHeader");
  });
});
