/**
 * Las pantallas de precios de la web según `NEXT_PUBLIC_TIERS_V2`: encendida venden Essential,
 * Essential+, Pro y Max; apagada, lo de siempre (Esencial+, Pro+ y Max+).
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DomUtils, parseDocument } from "htmlparser2";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/modules/account/api/subscription-actions", () => ({ elegirPlanAction: vi.fn() }));

import TerminosPage from "@/app/terminos/page";
import { PeriodoYPlanes, PrecioPrimerCobro } from "@/components/marketing/v3/empezar-planes";
import { Faqs } from "@/components/marketing/v3/faqs";
import {
  AlCambiarDePlan,
  ConsultasPorPlan,
  PreguntaCompartirPlan,
  RegistroPorPlan,
} from "@/components/marketing/v3/faqs-planes";
import { Landing } from "@/components/marketing/v3/landing";
import { UpgradePrompt } from "@/components/shared/upgrade-prompt";
import { scanLimit } from "@/lib/ai/limits";
import {
  AGENT_LEVEL,
  can,
  PLAN_BENEFITS,
  PLAN_LABEL,
  PLAN_PROMISE,
  PLAN_SEATS,
  planesEnVenta,
  precioPara,
  type PaidPlan,
} from "@/lib/plan";
import { ahorroDelPlan, planDestacado } from "@/lib/planes/vitrina";
import { PlanesPicker } from "@/modules/account/components/planes-picker";

const bandera = (v2: boolean) => {
  vi.stubEnv("NEXT_PUBLIC_TIERS_V2", v2 ? "1" : "");
  vi.stubEnv("NEXT_PUBLIC_ALTAS_ABIERTAS", "1");
};
const html = renderToStaticMarkup;
const NUEVOS = planesEnVenta(true);
const ANTERIORES = planesEnVenta(false);

afterEach(() => vi.unstubAllEnvs());

describe("textos de los planes nuevos", () => {
  it.each([...NUEVOS])("%s dice cuentas, consultas, escaneos y Crecimiento si lo trae", (p) => {
    const beneficios = PLAN_BENEFITS[p].join("\n");
    expect(beneficios).toContain(`Hasta ${PLAN_SEATS[p]} cuentas`);
    expect(beneficios).toContain(
      `Hasta ${scanLimit(p)} escaneos de recibos al mes para todo el hogar`,
    );
    expect(beneficios.includes("Crecimiento")).toBe(can(p, "crecimiento"));
    expect(AGENT_LEVEL[p].detalle).toMatch(/^Unas \d+ consultas al mes/);
  });

  it("ningún plan dice «ilimitado» ni «tokens»", () => {
    for (const p of [...ANTERIORES, ...NUEVOS]) {
      const todo = [PLAN_PROMISE[p], AGENT_LEVEL[p].detalle, ...PLAN_BENEFITS[p]].join(" ");
      expect(todo).not.toMatch(/ilimitad|token/i);
    }
  });
});

describe("plan destacado y ahorro del anual", () => {
  it("Essential+ con la bandera, Pro+ sin ella; siempre uno que se vende", () => {
    expect(planDestacado(true)).toBe("essplus");
    expect(planDestacado(false)).toBe("pro");
    for (const v2 of [true, false]) expect(planesEnVenta(v2)).toContain(planDestacado(v2));
  });

  it("el ahorro es el real, redondeado hacia abajo", () => {
    for (const p of NUEVOS) {
      const real =
        (1 - precioPara(p, "anual", false) / (12 * precioPara(p, "mensual", false))) * 100;
      expect(ahorroDelPlan(p)).toBe(Math.floor(real));
    }
    expect(NUEVOS.map((p) => ahorroDelPlan(p))).toEqual([16, 16, 33, 50]);
    expect(NUEVOS.map((p) => ahorroDelPlan(p, true))).toEqual([16, 16, 33, 50]);
  });
});

/** Cada pantalla que lista los planes en venta con su precio mensual. */
const PANTALLAS: [string, () => string][] = [
  ["landing", () => html(<Landing />)],
  ["/empezar", () => html(<PeriodoYPlanes plan="essplus" periodo="mensual" />)],
  ["/suscripcion", () => html(<PlanesPicker actual="ninguno" />)],
];

describe.each(PANTALLAS)("%s", (_nombre, pintar) => {
  const precio = (p: PaidPlan) => `$${precioPara(p, "mensual", false)}`;

  it("bandera encendida: solo los planes nuevos", () => {
    bandera(true);
    const h = pintar();
    for (const p of NUEVOS) expect(h).toContain(precio(p));
    for (const p of ANTERIORES) expect(h).not.toContain(precio(p));
    expect(h).toMatch(/(No incluye|Sin) Crecimiento/);
  });

  it("bandera apagada: solo los de hoy, sin nada de los nuevos", () => {
    bandera(false);
    const h = pintar();
    for (const p of ANTERIORES) expect(h).toContain(precio(p));
    for (const p of NUEVOS) expect(h).not.toContain(precio(p));
    expect(h).not.toMatch(/Essential|(incluye|Sin|Con) Crecimiento|Ahorrás/);
  });
});

describe("/empezar", () => {
  it("cada plan nuevo muestra sus escaneos y, en el anual, su ahorro", () => {
    bandera(true);
    const h = html(<PeriodoYPlanes plan="essplus" periodo="anual" />);
    for (const p of NUEVOS) {
      expect(h).toContain(`${scanLimit(p)} escaneos al mes para todo el hogar`);
    }
    expect(h).not.toContain("por grupo");
    expect([...h.matchAll(/Ahorrás (\d+) %/g)].map((m) => Number(m[1]))).toEqual(
      NUEVOS.map((p) => ahorroDelPlan(p)),
    );
  });

  it("el CSS muestra el primer cobro de todos los planes que se venden", () => {
    // El monto se elige con `:has()`: un plan sin su regla dejaría «Primer cobro: .» en blanco.
    const css = readFileSync("src/components/marketing/v3/empezar.css", "utf8");
    for (const v2 of [true, false]) {
      bandera(v2);
      const h = html(<PrecioPrimerCobro />);
      for (const p of planesEnVenta(v2)) {
        expect(h).toContain(`class="emp-precio-${p}"`);
        expect(css).toContain(`[value="${p}"]:checked) .emp-precio-${p}`);
      }
    }
  });
});

describe("landing y FAQ", () => {
  it("los botones de probar llevan a planes que se venden", () => {
    for (const v2 of [true, false]) {
      bandera(v2);
      for (const h of [html(<Landing />), html(<Faqs />)]) {
        expect(h).toContain(`href="/empezar?plan=${planDestacado(v2)}"`);
        const planes = [...h.matchAll(/\/empezar\?plan=(\w+)/g)].map((m) => m[1]);
        for (const p of planes) expect(planesEnVenta(v2)).toContain(p);
      }
    }
  });

  it("«¿Puedo compartir mi plan?» sale con la bandera y habla del hogar", () => {
    bandera(false);
    expect(html(<Faqs />)).not.toContain("¿Puedo compartir mi plan?");
    bandera(true);
    const h = html(<Faqs />);
    const desde = h.indexOf("¿Puedo compartir mi plan?");
    expect(desde).toBeGreaterThan(-1);
    const respuesta = h.slice(desde, h.indexOf("</details>", desde));
    expect(respuesta).toContain("sumando personas a tu hogar");
    expect(respuesta).not.toMatch(/separad/i);
  });

  it("con la bandera, las respuestas nombran los cuatro planes con sus números", () => {
    bandera(true);
    const texto = (el: React.ReactElement) => DomUtils.textContent(parseDocument(html(el)));
    expect(texto(<ConsultasPorPlan />)).toContain(
      "Alrededor de 90 consultas al mes en Essential, unas 120 en Essential+, unas 300 en Pro y unas 600 en Max. Son",
    );
    expect(texto(<PreguntaCompartirPlan />)).toContain(
      "En Essential entran hasta 2 personas, y en Essential+, Pro y Max, hasta 6, contándote a vos.",
    );
    for (const el of [<RegistroPorPlan key="r" />, <AlCambiarDePlan key="c" />]) {
      expect(texto(el)).not.toMatch(/tres planes|sin Pro/);
    }
  });

  it("la grilla acomoda la cantidad de planes que se venden", () => {
    // Con cuatro tarjetas en `repeat(3)`, Max quedaría solo en una segunda fila.
    for (const [hoja, grilla] of [
      ["src/components/marketing/v3/landing.css", ".planes"],
      ["src/styles/modules/assistant-memoria.css", ".planes-grid"],
      ["src/app/(web-v2)/suscripcion-v2/suscripcion-v2.css", ".sus2-grilla"],
    ] as const) {
      const css = readFileSync(hoja, "utf8");
      expect(css, hoja).toContain(`${grilla}:has(> :nth-child(${NUEVOS.length})) {`);
    }
  });

  it("con la bandera el FAQ no nombra los planes anteriores", () => {
    bandera(true);
    expect(html(<Faqs />)).not.toMatch(/Esencial\+|Pro\+|Max\+/);
  });
});

describe("términos", () => {
  it("bandera encendida: planes nuevos con sus cuentas, sin montos", () => {
    bandera(true);
    const h = html(<TerminosPage />);
    for (const p of NUEVOS) {
      expect(h).toContain(
        `<strong>${PLAN_LABEL[p]}:</strong> hasta ${PLAN_SEATS[p]} cuentas en el mismo hogar.`,
      );
    }
    expect(h).toContain("ese es el precio que rige para tu suscripción.");
    // Sin precios a propósito: los términos se leen también desde la app nativa.
    expect(h).not.toMatch(/USD|\$\s?\d|precios de referencia/);
    expect(h).not.toContain("Esencial+");
  });

  it("bandera apagada: los planes de hoy, sin montos", () => {
    bandera(false);
    const h = html(<TerminosPage />);
    expect(h).toContain("los planes Esencial+, Pro+ y Max+");
    expect(h).not.toMatch(/USD \d/);
  });
});

describe("UpgradePrompt", () => {
  it.each(["ess", "essplus"] as const)("%s: el destino es Pro, con Crecimiento", (p) => {
    bandera(true);
    const h = html(<UpgradePrompt plan={p} />);
    expect(h).toContain("Pasar a Pro ·");
    expect(h).toContain("Pro suma Crecimiento");
    for (const panel of ["Portafolio de inversiones", "Defensa Patrimonial", "Patrimonio:"]) {
      expect(h).toContain(panel);
    }
  });

  it("con la bandera nunca ofrece un plan que ya no se vende", () => {
    bandera(true);
    expect(html(<UpgradePrompt plan="ninguno" />)).toContain("Pasar a Essential ·");
    for (const p of ["esencial", "pro", "max", "progrupo"] as const) {
      expect(html(<UpgradePrompt plan={p} />)).toBe("");
    }
  });

  it("bandera apagada: la escalera de hoy", () => {
    bandera(false);
    expect(html(<UpgradePrompt plan="ninguno" />)).toContain("Pasar a Esencial+ ·");
    expect(html(<UpgradePrompt plan="esencial" />)).toContain("Pasar a Pro+ ·");
    expect(html(<UpgradePrompt plan="pro" />)).toContain("Pasar a Max+ ·");
  });
});

describe.each([false, true])("sin cuentas nuevas (planes nuevos: %s)", (v2) => {
  const cerrada = (el: React.ReactElement) => {
    bandera(v2);
    vi.stubEnv("NEXT_PUBLIC_ALTAS_ABIERTAS", "");
    return html(el);
  };
  const NOMBRES = [...ANTERIORES, ...NUEVOS].map((p) => PLAN_LABEL[p]).filter((n) => /\+$/.test(n));

  it.each([
    ["la portada", <Landing key="l" />],
    ["las preguntas", <Faqs key="f" />],
  ])("%s no vende: ni planes, ni precios, ni prueba, ni botones a /empezar", (_donde, el) => {
    const h = cerrada(el);
    expect(h).not.toContain('href="/empezar');
    expect(h).not.toMatch(/14 días|día 15|US\$|\/ mes/);
    for (const n of NOMBRES) expect(h).not.toContain(n);
    expect(h).toContain('href="/login"');
    expect(h).toContain('id="planes"');
  });

  it("con sesión sigue llevando al panel", () => {
    expect(cerrada(<Landing conSesion />)).toContain('href="/dashboard"');
  });
});
