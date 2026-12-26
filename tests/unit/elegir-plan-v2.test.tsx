/**
 * «Elegí tu plan» (/m/sin-plan con las suscripciones abiertas): lo que se promete sale de la tienda.
 * Sin prueba gratis de la tienda no se habla de prueba, y el precio es siempre el suyo.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PruebaGratis } from "@/lib/billing/store-offerings";

const tienda = vi.hoisted(() => ({ fase: "lista", ofertas: [] as unknown[], plataforma: "ios" }));
vi.mock("@/app/(mobile)/m/(app)/sin-plan/usar-compra-de-tienda", () => ({
  useCompraDeTienda: () => ({ ...tienda, ocupado: false, comprando: null, aviso: null }),
}));
vi.mock("@/app/(mobile)/m/components/cerrar-sesion-form", () => ({
  CerrarSesionForm: ({ children }: { children: React.ReactNode }) => <form>{children}</form>,
}));

import { ElegirPlanV2 } from "@/app/(mobile)/m/components/v2/elegir-plan-v2";
import { duracionDePrueba, renglonesDelPlan } from "@/lib/billing/paywall-planes";

const DOS_SEMANAS: PruebaGratis = { cantidad: 2, unidad: "semana" };
const grupo = (plan: string, m: number, a: number, prueba: PruebaGratis | null) => {
  const paq = (periodo: string, price: number) => ({
    identifier: `${plan}_${periodo}`,
    product: { identifier: `cartera_${plan}_${periodo}`, price, priceString: `₡${price}` },
    prueba,
  });
  return { plan, mensual: paq("mensual", m), anual: paq("anual", a) };
};
const ofertas = (prueba: PruebaGratis | null) => [
  grupo("ess", 100, 1000, prueba),
  grupo("essplus", 200, 2000, prueba),
  grupo("progrupo", 900, 9600, prueba),
];
const pintar = () => renderToStaticMarkup(<ElegirPlanV2 userId="u1" nombre="José" />);

beforeEach(() => {
  tienda.fase = "lista";
  tienda.ofertas = ofertas(DOS_SEMANAS);
});

describe("la lista", () => {
  it("con prueba: los días que da la tienda, sus precios y ningún plan elegido de antemano", () => {
    const html = pintar();
    expect(html).toContain("Tu cuenta está lista, José");
    expect(html).toContain("probalo 14 días. Hoy no pagás nada.");
    for (const precio of ["₡100", "₡200", "₡900"]) expect(html).toContain(precio);
    expect(html.match(/mkv-plan" aria-pressed="false"/g)).toHaveLength(3);
    expect(html).toContain("Elegí un plan para seguir");
  });

  it("sin prueba, o si un plan no la tiene, no se promete nada gratis", () => {
    tienda.ofertas = ofertas(null);
    expect(pintar()).not.toMatch(/14 días|gratis|no pagás nada/);
    tienda.ofertas = [...ofertas(DOS_SEMANAS).slice(0, 2), grupo("progrupo", 900, 9600, null)];
    expect(pintar()).not.toMatch(/14 días|gratis|no pagás nada/);
  });

  it("el ahorro del anual es el menor de los tres", () => {
    expect(pintar()).toContain("Anual, ahorrás 11 %");
  });

  it("siempre están Restaurar compras, Términos y Privacidad; nunca la web", () => {
    for (const fase of ["cargando", "lista", "sin-ofertas"]) {
      tienda.fase = fase;
      const html = pintar();
      expect(html).toContain("Restaurar compras");
      expect(html).toContain('href="/terminos"');
      expect(html).toContain('href="/privacidad"');
      expect(html).not.toMatch(/stripe|suscripcion|USD/i);
    }
  });
});

describe("los textos", () => {
  it("cada plan dice lo que lo distingue, con los números del contrato", () => {
    expect(renglonesDelPlan("ess")).toEqual([
      "Hasta 2 cuentas y 150 recibos al mes",
      "Presupuesto, sobres, metas y salida de deudas",
    ]);
    expect(renglonesDelPlan("essplus")).toEqual([
      "Hasta 6 cuentas y 250 recibos al mes",
      "Todo lo de Essential",
    ]);
    expect(renglonesDelPlan("progrupo")).toEqual([
      "Suma inversiones, protección y patrimonio",
      "Todo lo de Essential+",
    ]);
  });

  it("la duración de la prueba", () => {
    expect(duracionDePrueba(DOS_SEMANAS)).toBe("14 días");
    expect(duracionDePrueba({ cantidad: 1, unidad: "dia" })).toBe("1 día");
    expect(duracionDePrueba({ cantidad: 1, unidad: "mes" })).toBe("1 mes");
  });
});
