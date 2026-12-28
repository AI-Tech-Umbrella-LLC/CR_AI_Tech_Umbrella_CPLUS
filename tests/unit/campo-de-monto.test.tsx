/**
 * El campo de monto de `/m` (`MoneyField`) con cualquier número guardado. Leía «4.125» como 4125, no
 * reconocía el número con el que lo sembraron y volvía a sembrarse sin fin: la hoja no abría.
 *
 * Sin jsdom: se llama al componente con un estado propio, que repite el dibujo como lo hace React.
 */
import { readFileSync } from "node:fs";

import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const e = vi.hoisted(() => ({
  manual: false,
  texto: undefined as string | undefined,
  otra: false,
}));
vi.mock("react", async (original) => {
  const real = await original<typeof import("react")>();
  return {
    ...real,
    useState: (inicial: unknown) => {
      if (!e.manual) return real.useState(inicial);
      if (e.texto === undefined) e.texto = (inicial as () => string)();
      return [e.texto, (t: string) => ((e.texto = t), (e.otra = true))];
    },
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/modules/wealth/api/actions", () => ({}));
vi.mock("@/app/(mobile)/m/components/form-kit/toast", () => ({
  useToast: () => ({ show: () => {} }),
}));
// En el servidor el portal no dibuja nada, y la prueba de «Editar» pasaría en falso.
vi.mock("@/app/(mobile)/m/components/mobile-portal", () => ({
  MobilePortal: ({ children }: { children: ReactNode }) => children,
}));

import { MoneyField } from "@/app/(mobile)/m/components/form-kit/fields";
import { HoldingWizardSheet } from "@/app/(mobile)/m/(app)/inversiones/inversiones-forms";
import { comoNativo, type Holding } from "@/modules/wealth/types";

type Props = Parameters<typeof MoneyField>[0];
type Entrada = { value: string; onChange: (ev: { target: { value: string } }) => void };

/** Un campo montado: su padre guarda lo que el campo devuelve, como hacen todas las pantallas. */
function montar(valor: number | undefined, props: Partial<Props> = {}) {
  let guardado = valor;
  e.texto = undefined;
  const dibujar = (): Entrada => {
    e.manual = true;
    try {
      for (let vueltas = 0; vueltas < 25; vueltas++) {
        e.otra = false;
        const campo = MoneyField({
          name: "a",
          label: "a",
          currency: "USD",
          ...props,
          value: guardado,
          onChange: (v) => void (guardado = v),
        }) as ReactElement<{ children: ReactElement<{ children: ReactElement<Entrada>[] }> }>;
        if (!e.otra) return campo.props.children.props.children[1]!.props;
      }
    } finally {
      e.manual = false;
    }
    throw new Error("el campo entra en bucle");
  };
  const escribir = (t: string) => dibujar().onChange({ target: { value: t } });
  return {
    texto: () => dibujar().value,
    /** Vuelve a escribir lo que se ve: tiene que significar lo mismo. */
    releer: () => (escribir(dibujar().value), dibujar(), guardado),
    /** Lo que queda en el campo y lo que se guarda, tecla por tecla. */
    teclear: (t: string) => {
      for (let i = 1; i <= t.length; i++) escribir(t.slice(0, i));
      return { texto: dibujar().value, valor: guardado };
    },
    desdeAfuera: (v: number | undefined) => ((guardado = v), dibujar().value),
  };
}

const TIPOS: [string, Partial<Props>][] = [
  ["monto", {}],
  ["porcentaje", { currency: "%" }],
  ["precio por unidad", { precioPorUnidad: true }],
  ["cantidad", { cantidad: true }],
];

beforeEach(() => {
  e.manual = false;
});

describe.each(TIPOS)("%s: lo que muestra y lo que devuelve es el mismo número", (_, props) => {
  const NUMEROS = [
    0,
    1,
    28.1,
    49.995,
    4.125,
    36.125,
    0.0462,
    0.125,
    1e-7,
    1.234e-7,
    1234567.891,
    1500,
    12_500,
    1_500_000.5,
    0.1 + 0.2,
    10_493.441,
    1.5e-10,
  ];
  it.each(NUMEROS.flatMap((n) => (n === 0 ? [n] : [n, -n])))("%s", (n) => {
    const campo = montar(n, props);
    expect(campo.texto()).not.toMatch(/e/i);
    expect(campo.releer()).toBe(n);
  });

  it.each([undefined, NaN, Infinity])("%s se ve vacío", (n) => {
    expect(montar(n, props).texto()).toBe("");
  });

  it("ni un número que ninguna columna puede guardar lo deja en bucle", () => {
    expect(() => montar(1e21, props).texto()).not.toThrow();
  });

  it("sigue al valor que cambia desde afuera", () => {
    const campo = montar(10, props);
    campo.texto();
    expect(campo.desdeAfuera(undefined)).toBe("");
    expect(campo.desdeAfuera(28.1)).toBe("28.1");
  });
});

describe("un monto normal se ve y se escribe como hoy", () => {
  it.each([
    [1500, "1500"],
    [12_500, "12500"],
    [28.1, "28.1"],
    [1500.5, "1500.5"],
    [49.99, "49.99"],
    [0.125, "0.125"],
    [36.1251, "36.1251"],
  ])("guardado %s se ve %s", (n, texto) => {
    expect(montar(n).texto()).toBe(texto);
  });

  it.each(["CRC", "USD"])("%s: miles con punto, decimales con coma", (currency) => {
    for (const [t, valor] of [
      ["1.500", 1500],
      ["1500,50", 1500.5],
      ["1.500.000", 1_500_000],
      ["1.500,50", 1500.5],
      ["1,500", 1500],
      ["2,5", 2.5],
      ["1500,", 1500],
    ] as const) {
      expect(montar(undefined, { currency }).teclear(t)).toEqual({ texto: t, valor });
    }
  });

  it("solo los de tres decimales, que hoy no abrían, se escriben de otra forma", () => {
    expect(montar(36.125).texto()).toBe("36,1250");
    expect(montar(1234567.891).texto()).toBe("1234567,8910");
    expect(montar(-49.995).texto()).toBe("-49,9950");
  });
});

describe("un porcentaje o un precio por unidad acepta los decimales que su dato guarda", () => {
  it.each(TIPOS.slice(1))("%s: guardado 4,125 se ve «4,125»; escrito, vale 4,125", (_, props) => {
    expect(montar(4.125, props).texto()).toBe("4,125");
    expect(montar(undefined, props).teclear("4,125")).toEqual({ texto: "4,125", valor: 4.125 });
    expect(montar(undefined, props).teclear("0,0462").valor).toBe(0.0462);
    expect(montar(undefined, props).teclear("36,12512").valor).toBe(36.12512);
  });

  it("un porcentaje no tiene miles: «4.125» con punto también es 4,125", () => {
    expect(montar(undefined, { currency: "%" }).teclear("4.125").valor).toBe(4.125);
  });

  it("un precio sí los tiene: «12.500» colones siguen siendo doce mil quinientos", () => {
    const props = { currency: "CRC", precioPorUnidad: true };
    expect(montar(undefined, props).teclear("12.500").valor).toBe(12_500);
    expect(montar(undefined, props).teclear("1.234,567").valor).toBe(1234.567);
  });
});

describe("«Editar» una inversión abre con lo que tenga guardado", () => {
  const editar = (h: Partial<Holding>) =>
    [
      ...renderToStaticMarkup(
        <HoldingWizardSheet
          open
          onClose={() => {}}
          primaryCurrency="USD"
          prefill={comoNativo({
            id: "p1",
            symbol: "AAA",
            assetType: "accion",
            quantity: 10,
            averageCost: 20,
            currency: "USD",
            label: "Posición de prueba",
            ...h,
          })}
          editId="p1"
        />,
      ).matchAll(/<input[^>]*m-money-inp[^>]*>/g),
    ].map((m) => m[0].match(/value="([^"]*)"/)?.[1]);

  it("con un dividendo del 4,125 %", () => {
    expect(editar({ payoutEnabled: true, payoutMode: "yield", payoutRatePct: 4.125 })).toContain(
      "4,125",
    );
  });

  it.each([
    ["un valor", { currentValueManual: 1234.567 }],
    ["una renta", { rentalIncome: 1234.567 }],
  ])("con %s de tres decimales", (_, h) => {
    expect(editar({ assetType: "inmueble", quantity: 1, ...h })).toContain("1234,5670");
  });

  it("con cantidad × promedio de tres decimales (1,5 × 33,33)", () => {
    expect(editar({ quantity: 1.5, averageCost: 33.33 }).filter(Boolean)).toHaveLength(2);
  });

  it("los cuatro precios por unidad de inversiones lo declaran", () => {
    const dir = "src/app/(mobile)/m/(app)/inversiones";
    const fuente = ["inversiones-forms.tsx", "holding-detail.tsx"]
      .map((f) => readFileSync(`${dir}/${f}`, "utf8"))
      .join("\n");
    const campos = fuente.match(/<MoneyField[\s\S]*?\/>/g)!;
    const precios = campos.filter((c) => /name="(unitPrice|contribPrice|alertTarget)"/.test(c));
    expect(precios).toHaveLength(4);
    for (const c of precios) expect(c).toMatch(/\sprecioPorUnidad\s/);
    expect(campos.filter((c) => /\sprecioPorUnidad\s/.test(c))).toHaveLength(4);
  });
});

describe("«Unidades vendidas» lee una cantidad, no un monto", () => {
  it("«1,125» son una unidad y fracción, no mil ciento veinticinco", () => {
    expect(montar(undefined, { cantidad: true }).teclear("1,125").valor).toBe(1.125);
    expect(montar(undefined, { cantidad: true }).teclear("0,00000125").valor).toBe(0.00000125);
    expect(montar(undefined, { cantidad: true }).teclear("1.500").valor).toBe(1500);
  });

  it("el campo de la venta lo declara", () => {
    const fuente = readFileSync(
      "src/app/(mobile)/m/(app)/inversiones/inversiones-forms.tsx",
      "utf8",
    );
    const campos = fuente.match(/<MoneyField[\s\S]*?\/>/g)!;
    for (const c of campos.filter((x) => x.includes('name="quantitySold"')))
      expect(c).toMatch(/\scantidad\s/);
  });
});
