/**
 * Con `NEXT_PUBLIC_TIERS_V2` apagada, producción se ve igual que antes de los precios finales y de
 * Max. Las capturas de `__snapshots__` se grabaron con el código anterior a ese cambio: si una
 * cambia, cambió lo que hoy ve la gente. No se actualizan para que la prueba pase.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DomUtils, parseDocument } from "htmlparser2";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/modules/account/api/subscription-actions", () => ({
  elegirPlanAction: vi.fn(),
  abrirFacturacionAction: vi.fn(),
  cancelarBajadaAction: vi.fn(),
}));

import { TarjetasDePlanV2 } from "@/app/(web-v2)/suscripcion-v2/acciones-v2";
import TerminosPage from "@/app/terminos/page";
import { PeriodoYPlanes, PrecioPrimerCobro } from "@/components/marketing/v3/empezar-planes";
import { Faqs } from "@/components/marketing/v3/faqs";
import {
  AlCambiarDePlan,
  ConsultasPorPlan,
  DiferenciaEntrePlanes,
  PreguntaCompartirPlan,
  RegistroPorPlan,
} from "@/components/marketing/v3/faqs-planes";
import { Landing } from "@/components/marketing/v3/landing";
import { PlanesLanding } from "@/components/marketing/v3/landing-planes";
import { UpgradePrompt } from "@/components/shared/upgrade-prompt";
import { renglonesDelPlan } from "@/lib/billing/paywall-planes";
import { agruparPorPlan } from "@/lib/billing/store-offerings";
import { PRODUCTOS_TIENDA } from "@/lib/billing/store-products";
import { PAID_PLANS, PLAN_LABEL, planesEnVenta, precioPara, type Plan } from "@/lib/plan";
import { PlanesPicker } from "@/modules/account/components/planes-picker";

const html = renderToStaticMarkup;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "");
  vi.stubEnv("NEXT_PUBLIC_ALTAS_ABIERTAS", "1");
});
afterEach(() => vi.unstubAllEnvs());

describe("bandera apagada: el mismo HTML de siempre", () => {
  it.each([
    ["portada, tarjetas", <PlanesLanding key="a" />],
    ["preguntas, registro", <RegistroPorPlan key="b" />],
    ["preguntas, consultas", <ConsultasPorPlan key="c" />],
    ["preguntas, diferencia", <DiferenciaEntrePlanes key="d" />],
    ["preguntas, cambiar de plan", <AlCambiarDePlan key="e" />],
    ["/empezar mensual", <PeriodoYPlanes key="f" plan="pro" periodo="mensual" />],
    ["/empezar anual", <PeriodoYPlanes key="g" plan="max" periodo="anual" />],
    ["/empezar, primer cobro", <PrecioPrimerCobro key="h" />],
    ["/suscripcion sin plan", <PlanesPicker key="i" actual="ninguno" />],
    ["/suscripcion con Max+", <PlanesPicker key="j" actual="max" />],
    ["/suscripcion v2 sin plan", <TarjetasDePlanV2 key="k" actual="ninguno" />],
    ["/suscripcion v2 con Max+", <TarjetasDePlanV2 key="l" actual="max" />],
  ])("%s", (_nombre, el) => {
    expect(html(el)).toMatchSnapshot();
  });

  it("términos, 3.1: los planes de hoy", () => {
    // Solo el punto que nombra los planes: el resto (la fecha, por ejemplo) cambia por su cuenta.
    expect(/<p><strong>3\.1 Planes\.<\/strong>.*?<\/p>/.exec(html(<TerminosPage />))?.[0]).toBe(
      "<p><strong>3.1 Planes.</strong> CARTERA+ ofrece los planes Esencial+, Pro+ y Max+, con pago mensual o anual. Antes de confirmar la compra te mostramos el precio, la moneda y lo que incluye cada plan; ese es el precio que rige para tu suscripción.</p>",
    );
  });

  it.each(["ninguno", ...PAID_PLANS] as Plan[])("el aviso de subir de plan desde %s", (p) => {
    expect(html(<UpgradePrompt plan={p} />)).toMatchSnapshot();
  });

  it("«¿Puedo compartir mi plan?» no sale", () => {
    expect(html(<PreguntaCompartirPlan />)).toBe("");
  });

  it("la portada y las preguntas enteras no nombran ni cobran un plan nuevo", () => {
    for (const h of [html(<Landing />), html(<Faqs />)]) {
      expect(h).not.toMatch(/Essential|Wealth/);
      for (const p of planesEnVenta(true)) {
        expect(h).not.toContain(`$${precioPara(p, "mensual", false)}`);
        expect(h).not.toContain(`plan=${p}"`);
      }
    }
    // En las preguntas, los planes de hoy se nombran sin el «+»; en la portada, siempre con él.
    const portada = DomUtils.textContent(parseDocument(html(<Landing />)));
    expect(portada).toContain("Max+");
    expect(portada).not.toMatch(/\bMax\b(?!\+)/);
  });
});

describe("bandera apagada: la tienda", () => {
  it("aunque la oferta traiga todos los productos, salen los tres de siempre con sus textos", () => {
    const todos = Object.keys(PRODUCTOS_TIENDA).map((id) => ({ product: { identifier: id } }));
    const planes = agruparPorPlan(todos, { enVenta: planesEnVenta(false) }).map((g) => g.plan);
    expect(planes.map((p) => [PLAN_LABEL[p], ...renglonesDelPlan(p)])).toMatchSnapshot();
  });
});
