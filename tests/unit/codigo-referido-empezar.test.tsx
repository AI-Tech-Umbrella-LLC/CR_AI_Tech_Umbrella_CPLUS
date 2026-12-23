/**
 * D6 · El código de referido en /empezar.
 *
 *  · Quién ve el precio con código: sin sesión, una cookie con un código que existe; con sesión,
 *    el referido vigente (primero se atribuye la cookie). Uno anulado ve lista. Con la bandera
 *    apagada, nada.
 *  · Lo que se pinta: con código, los precios del código en los dos períodos (y el de lista
 *    tachado); sin código, el HTML de siempre.
 *  · El campo aparece solo con la bandera y no viaja con el alta (sin `name`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/auth/actions", () => ({
  empezarAction: vi.fn(),
  signInWithGoogleAction: vi.fn(),
  reanudarPagoAction: vi.fn(),
  signOutAction: vi.fn(),
}));
vi.mock("@/lib/referrals/acciones", () => ({ guardarCodigoReferidoAction: vi.fn() }));

let cookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (cookie ? { value: cookie } : undefined) }),
}));
const orden: string[] = [];
let existe = true;
let vigente = false;
vi.mock("@/lib/referrals/aplicar", () => ({
  validarCodigoReferido: async () => {
    orden.push("validar");
    return existe;
  },
  referidoVigente: async () => {
    orden.push("vigente");
    return vigente;
  },
}));
vi.mock("@/lib/referrals/service", () => ({
  attributeReferralFromCookie: async () => {
    orden.push("atribuir");
    return "atribuido";
  },
}));

import { codigoEnPantalla } from "@/lib/referrals/codigo-en-pantalla";
import { PeriodoYPlanes, PrecioPrimerCobro } from "@/components/marketing/v3/empezar-planes";
import { EmpezarForm } from "@/components/marketing/v3/empezar-form";
import { ReanudarPago } from "@/components/marketing/v3/empezar-reanudar";
import { planesEnVenta, precioPara, PERIODOS } from "@/lib/plan";

const html = renderToStaticMarkup;
const bandera = (on: boolean) => vi.stubEnv("NEXT_PUBLIC_TIERS_V2", on ? "1" : "");

beforeEach(() => {
  cookie = undefined;
  existe = true;
  vigente = false;
  orden.length = 0;
  bandera(true);
});
afterEach(() => vi.unstubAllEnvs());

describe("codigoEnPantalla", () => {
  it("con la bandera apagada no hay código ni consultas", async () => {
    bandera(false);
    cookie = "ABCD2345";
    expect(await codigoEnPantalla(null)).toEqual({ conCodigo: false, codigo: null });
    expect(orden).toEqual([]);
  });

  it("sin sesión: una cookie con un código que existe da el precio con código", async () => {
    cookie = "abcd2345";
    expect(await codigoEnPantalla(null)).toEqual({ conCodigo: true, codigo: "ABCD2345" });
  });

  it("sin sesión: un código que no existe, o sin cookie, da lista", async () => {
    expect(await codigoEnPantalla(null)).toEqual({ conCodigo: false, codigo: null });
    cookie = "ABCD2345";
    existe = false;
    expect(await codigoEnPantalla(null)).toEqual({ conCodigo: false, codigo: null });
  });

  it("una cookie con forma inválida ni se consulta", async () => {
    cookie = "O0I1";
    expect(await codigoEnPantalla(null)).toEqual({ conCodigo: false, codigo: null });
    expect(orden).toEqual([]);
  });

  it("con sesión: primero se atribuye y manda el referido vigente", async () => {
    cookie = "ABCD2345";
    vigente = true;
    expect(await codigoEnPantalla("u1")).toEqual({ conCodigo: true, codigo: "ABCD2345" });
    expect(orden).toEqual(["atribuir", "vigente"]);
  });

  it("con sesión y el referido anulado: lista, aunque tenga la cookie", async () => {
    cookie = "ABCD2345";
    vigente = false;
    expect(await codigoEnPantalla("u1")).toEqual({ conCodigo: false, codigo: null });
  });
});

describe("precios en /empezar", () => {
  it("con código: el precio del código en los dos períodos y el de lista tachado", () => {
    const h = html(<PeriodoYPlanes plan="essplus" periodo="anual" conCodigo />);
    for (const p of planesEnVenta(true)) {
      for (const per of PERIODOS) {
        expect(h).toContain(`</s>$${precioPara(p, per, true)}`);
        expect(h).toContain(`<s class="emp-lista">$${precioPara(p, per, false)}</s>`);
      }
    }
    expect(h).toContain("Precios con tu código de referido.");
    const cobro = html(<PrecioPrimerCobro conCodigo />);
    expect(cobro).toContain(`${precioPara("essplus", "anual", true)}`);
  });

  it("sin código el HTML es el de antes de D6", () => {
    for (const on of [true, false]) {
      bandera(on);
      const antes = html(<PeriodoYPlanes plan="essplus" periodo="mensual" />);
      expect(html(<PeriodoYPlanes plan="essplus" periodo="mensual" conCodigo={false} />)).toBe(
        antes,
      );
      expect(antes).not.toContain("emp-lista");
      expect(antes).not.toContain("código");
    }
  });
});

describe("el campo", () => {
  const props = {
    plan: "essplus" as const,
    periodo: "mensual" as const,
    fechaCobro: "5 de enero",
    errorPago: false,
    errorPrecio: null,
  };

  it("sin `codigo` (bandera apagada) no hay campo", () => {
    bandera(false);
    const h = html(<EmpezarForm {...props} />);
    expect(h).not.toContain("Código de referido");
    expect(html(<EmpezarForm {...props} codigo={null} />)).toBe(h);
  });

  it("con la bandera: campo sin `name`, que no viaja con el alta", () => {
    const h = html(<EmpezarForm {...props} codigo={{ conCodigo: false, codigo: null }} />);
    expect(h).toContain("Código de referido");
    expect(h).toContain('aria-label="Código de referido"');
    expect(h).not.toMatch(/name="codigo/);
    expect(h).toMatch(/<button type="button"[^>]*emp-codigo-btn/);
  });

  it("aplicado: lo dice y el primer cobro sale con código", () => {
    const h = html(<EmpezarForm {...props} codigo={{ conCodigo: true, codigo: "ABCD2345" }} />);
    expect(h).toContain("aplicado");
    expect(h).toContain("ABCD2345");
    expect(h).toContain(`${precioPara("essplus", "mensual", true)}`);
  });

  it("también en «reanudar»", () => {
    const h = html(
      <ReanudarPago
        plan="essplus"
        periodo="mensual"
        email="vos@correo.com"
        errorPago={false}
        errorPrecio={null}
        yaUsoPrueba={false}
        codigo={{ conCodigo: false, codigo: null }}
      />,
    );
    expect(h).toContain("Código de referido");
  });
});
