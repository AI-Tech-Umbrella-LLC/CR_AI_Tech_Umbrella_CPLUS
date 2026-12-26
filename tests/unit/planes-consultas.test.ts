import { createElement } from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Landing } from "@/components/marketing/v3/landing";
import { Faqs } from "@/components/marketing/v3/faqs";
import { AGENT_LEVEL } from "@/lib/plan";

/**
 * La landing, la página de suscripción y el FAQ prometen lo mismo sobre el uso de
 * My Agent C+. Antes las tarjetas decían «Uso limitado / Mayor uso» y el FAQ «100 / 250 /
 * 500 consultas al mes»: dos respuestas distintas a la misma pregunta.
 */
afterEach(() => vi.unstubAllEnvs());

const landing = () => renderToStaticMarkup(createElement(Landing));
const faq = () => renderToStaticMarkup(createElement(Faqs));

const CASOS = [
  { bandera: "", cifras: { esencial: "100", pro: "250", max: "500" } },
  { bandera: "1", cifras: { ess: "90", essplus: "120", progrupo: "300" } },
] as const;

describe.each(CASOS)("consultas al mes, bandera «$bandera»", ({ bandera, cifras }) => {
  for (const [plan, n] of Object.entries(cifras)) {
    it(`${plan}: ${n} en plan.ts, la landing y el FAQ`, () => {
      vi.stubEnv("NEXT_PUBLIC_TIERS_V2", bandera);
      vi.stubEnv("NEXT_PUBLIC_ALTAS_ABIERTAS", "1");
      expect(AGENT_LEVEL[plan as keyof typeof AGENT_LEVEL].detalle).toContain(
        `Unas ${n} consultas al mes`,
      );
      expect(landing()).toContain(`Unas ${n} consultas al mes`);
      expect(faq()).toMatch(new RegExp(`${n}( consultas al mes)? en`));
    });
  }

  it("nadie vuelve al copy vago", () => {
    vi.stubEnv("NEXT_PUBLIC_TIERS_V2", bandera);
    vi.stubEnv("NEXT_PUBLIC_ALTAS_ABIERTAS", "1");
    expect(landing()).not.toMatch(/Uso limitado|Mayor uso|Máxima capacidad/);
  });
});
