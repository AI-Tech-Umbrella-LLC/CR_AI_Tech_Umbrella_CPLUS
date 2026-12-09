import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { AGENT_LEVEL } from "@/lib/plan";

/**
 * La landing, la página de suscripción y el FAQ prometen lo mismo sobre el uso de
 * My Agent C+. Antes las tarjetas decían «Uso limitado / Mayor uso» y el FAQ «100 / 250 /
 * 500 consultas al mes»: dos respuestas distintas a la misma pregunta.
 */
describe("consultas al mes: una sola cifra en toda la web", () => {
  const faq = readFileSync("src/components/marketing/v3/faqs.tsx", "utf8");
  const landing = readFileSync("src/components/marketing/v3/landing.tsx", "utf8");
  const cifras = { esencial: "100", pro: "250", max: "500" } as const;

  for (const [plan, n] of Object.entries(cifras)) {
    it(`${plan}: ${n}`, () => {
      expect(AGENT_LEVEL[plan as keyof typeof cifras].detalle).toContain(
        `Unas ${n} consultas al mes`,
      );
      expect(landing).toContain(`Unas ${n} consultas al mes`);
      expect(faq).toMatch(new RegExp(`${n}( consultas al mes)? en`));
    });
  }

  it("nadie vuelve al copy vago", () => {
    expect(landing).not.toMatch(/Uso limitado|Mayor uso|Máxima capacidad/);
  });
});
