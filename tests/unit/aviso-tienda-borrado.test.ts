/**
 * Aviso de suscripción de tienda al borrar la cuenta (Apple 5.1.1(v)): cuándo aparece y qué
 * tienda nombra. Borrar la cuenta corta Stripe, pero la tienda sigue cobrando.
 */
import { describe, it, expect } from "vitest";
import {
  avisoTiendaAlBorrar,
  GESTION_TIENDA,
  tiendaQueSigueCobrando,
} from "@/lib/billing/aviso-tienda-borrado";

const tiendaViva = {
  plan: "pro",
  stripe_subscription_id: null,
  store_subscription_active: true,
  store_product_id: "cartera_pro_mensual",
  store_platform: "ios",
};

describe("tiendaQueSigueCobrando", () => {
  it("App Store activa con producto → ios", () => {
    expect(tiendaQueSigueCobrando(tiendaViva)).toBe("ios");
  });

  it("Google Play activa con producto (base plan pegado) → android", () => {
    expect(
      tiendaQueSigueCobrando({
        ...tiendaViva,
        store_platform: "android",
        store_product_id: "cartera_proplus_mensual:anual",
      }),
    ).toBe("android");
  });

  it("la tienda gana aunque quede un stripe_subscription_id viejo", () => {
    expect(tiendaQueSigueCobrando({ ...tiendaViva, stripe_subscription_id: "sub_123" })).toBe(
      "ios",
    );
  });

  it("suscripción de tienda inactiva (cancelada/vencida) → sin aviso", () => {
    expect(tiendaQueSigueCobrando({ ...tiendaViva, store_subscription_active: false })).toBeNull();
  });

  it("sin store_product_id → sin aviso", () => {
    expect(tiendaQueSigueCobrando({ ...tiendaViva, store_product_id: null })).toBeNull();
    expect(tiendaQueSigueCobrando({ ...tiendaViva, store_product_id: "" })).toBeNull();
  });

  it("sin plataforma conocida → sin aviso (no se inventa la tienda)", () => {
    expect(tiendaQueSigueCobrando({ ...tiendaViva, store_platform: null })).toBeNull();
    expect(tiendaQueSigueCobrando({ ...tiendaViva, store_platform: "amazon" })).toBeNull();
  });

  it("paga por Stripe → sin aviso (Stripe lo cancela el borrado)", () => {
    expect(
      tiendaQueSigueCobrando({
        plan: "pro",
        stripe_subscription_id: "sub_123",
        store_subscription_active: false,
        store_product_id: null,
        store_platform: null,
      }),
    ).toBeNull();
  });

  it("sin suscripción → sin aviso", () => {
    expect(tiendaQueSigueCobrando({ plan: "ninguno" })).toBeNull();
  });
});

describe("avisoTiendaAlBorrar", () => {
  it("nombra la tienda que cobra, en voseo", () => {
    expect(avisoTiendaAlBorrar("ios")).toBe(
      "Tu suscripción la cobra App Store. Borrar la cuenta no la cancela: cancelala en los ajustes de tu teléfono.",
    );
    expect(avisoTiendaAlBorrar("android")).toContain("Google Play");
  });

  it("cada tienda tiene su página de suscripciones", () => {
    expect(GESTION_TIENDA.ios).toBe("https://apps.apple.com/account/subscriptions");
    expect(GESTION_TIENDA.android).toContain("package=com.compoundascend.cartera");
  });
});
