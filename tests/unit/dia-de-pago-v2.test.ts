/**
 * Día de pago en `/m` v2: lo que la hoja escribe (`lib/dia-de-pago-v2`) y sus límites. Lo que hay
 * que demostrar: que cada texto dice la verdad sobre lo que se guarda, que la hoja usa la acción de
 * siempre con la moneda del destino, y que con la bandera apagada no queda rastro.
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Destino } from "@/lib/dia-de-pago/reparto";
import { diaDePagoEnabled } from "@/lib/flags";
import { leerMontoTecleado } from "@/lib/monto-tecleado";

import {
  detalleDelDestino,
  dinero,
  estadoEnPalabras,
  gruposALaVista,
  leerCampo,
  lineaDeLoQueQueda,
  loQueNoSeRegistra,
  montoEnElCampo,
  resultadoDelRegistro,
  rotuloDeRegistrar,
  tiposDeCambio,
  yaAportado,
} from "../../src/app/(mobile)/m/lib/dia-de-pago-v2";

const M = "src/app/(mobile)/m";
const leer = (ruta: string) => readFileSync(ruta, "utf8");
const TASAS = { USD: 1, CRC: 510 };
const destino = (o: Partial<Destino> & Pick<Destino, "id" | "tipo">): Destino => ({
  nombre: o.id,
  moneda: "CRC",
  plan: 0,
  falta: 0,
  aportes: [],
  ...o,
});

describe("los montos", () => {
  it("se muestran con céntimos solo si los tienen, y con nueve dígitos enteros", () => {
    expect(dinero(999_999_999, "CRC")).toBe("₡999.999.999");
    expect(dinero(24.69, "USD")).toBe("$24,69");
  });

  it("lo que se escribe en el campo se vuelve a leer igual", () => {
    for (const n of [1, 150, 1_500, 83_333.33, 0.5, 999_999_999, 12_345.6])
      expect(leerMontoTecleado(montoEnElCampo(n), { decimales: 2 }).valor).toBe(n);
    expect(montoEnElCampo(0)).toBe("");
  });

  it("vacío es cero; lo que no se entiende es un error y nunca otro número", () => {
    expect(leerCampo("")).toEqual({ monto: 0 });
    expect(leerCampo("2 mil")).toEqual({ monto: 2_000 });
    expect(leerCampo("-500").error).toBeTruthy();
    expect(leerCampo("diez").error).toBeTruthy();
  });
});

describe("cada destino y su grupo", () => {
  it("dice lo que falta de cada uno, en su moneda", () => {
    expect(
      detalleDelDestino(destino({ id: "a", tipo: "sobre", plan: 200_000, falta: 150_000 })),
    ).toBe("Por cubrir ₡150.000 de ₡200.000");
    expect(
      detalleDelDestino(destino({ id: "a", tipo: "meta", moneda: "USD", plan: 100, falta: 40 })),
    ).toBe("Faltan $40 de su aporte del mes");
    expect(detalleDelDestino(destino({ id: "a", tipo: "fondo", plan: 100 }))).toBe(
      "Su aporte del mes está al día",
    );
    expect(detalleDelDestino(destino({ id: "a", tipo: "meta" }))).toBe("Sin aporte mensual");
  });

  it("los sobres se recortan; un fondo o una meta que recibe algo siempre se ve", () => {
    const muchos = (tipo: Destino["tipo"], n: number) =>
      Array.from({ length: n }, (_, i) => destino({ id: `${tipo}${i}`, tipo, falta: 10 + i }));
    const [sobres, metas] = gruposALaVista(
      [...muchos("sobre", 7), ...muchos("meta", 7), destino({ id: "quieta", tipo: "meta" })],
      { moneda: "CRC" },
      TASAS,
    );
    expect(sobres!.visibles.map((d) => d.id)).toEqual(["sobre6", "sobre5", "sobre4", "sobre3"]);
    expect(sobres!.verMas).toBe("Ver los otros 3 sobres");
    expect(metas!.visibles).toHaveLength(7);
    expect(metas!.verMas).toBe("Ver la otra meta");
  });

  it("un grupo sin nada pendiente ofrece ver los suyos, y uno que no existe no sale", () => {
    const r = gruposALaVista(
      [destino({ id: "a", tipo: "fondo" }), destino({ id: "b", tipo: "fondo" })],
      { moneda: "CRC" },
      TASAS,
    );
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ tipo: "fondo", visibles: [], verMas: "Ver los 2 fondos" });
  });
});

describe("lo que queda, el tipo de cambio y el final", () => {
  const estado = { porGrupo: { sobre: 0, fondo: 0, meta: 0 }, asignado: 0, queda: 0, exceso: 0 };
  it("dice si sobra, si calza o por cuánto se pasó", () => {
    expect(lineaDeLoQueQueda({ ...estado, queda: 5_000 }, "CRC").texto).toBe(
      "Te quedan ₡5.000 sin asignar",
    );
    // Sin felicitar: la propuesta también puede calzar, y nadie decidió nada todavía.
    expect(lineaDeLoQueQueda(estado, "CRC").texto).toBe("No queda nada sin asignar");
    expect(lineaDeLoQueQueda({ ...estado, exceso: 5_000 }, "CRC")).toEqual({
      texto: "Hay ₡5.000 de más",
      tono: "exceso",
    });
  });

  it("el tipo de cambio se dice en el mismo sentido desde las dos monedas", () => {
    const usd = [destino({ id: "a", tipo: "meta", moneda: "USD" })];
    const enColones = [destino({ id: "a", tipo: "meta" })];
    expect(tiposDeCambio("CRC", usd, TASAS)).toEqual(["₡510,00 por $1"]);
    expect(tiposDeCambio("USD", enColones, TASAS)).toEqual(["₡510,00 por $1"]);
    expect(tiposDeCambio("CRC", enColones, TASAS)).toEqual([]);
  });

  it("el final cuenta lo que sí y lo que no", () => {
    const r = { id: "a", nombre: "Viaje", monto: 1, moneda: "CRC", previos: [] };
    expect(resultadoDelRegistro([{ ...r, estado: "guardado" }])).toEqual({
      completo: true,
      titulo: "Aporte registrado",
      texto: "Ya lo ves en Planes y en Transacciones.",
    });
    expect(resultadoDelRegistro([{ ...r, estado: "fallo" }]).texto).toMatch(/^No se registró/);
    const medias = resultadoDelRegistro([
      { ...r, estado: "guardado" },
      { ...r, id: "b", estado: "sin_respuesta" },
    ]);
    expect(medias.completo).toBe(false);
    expect(medias.texto).toMatch(/^Se registró 1 de 2\./);
    expect(estadoEnPalabras({ ...r, estado: "sin_respuesta" })).toMatch(/^Sin confirmar/);
    expect(rotuloDeRegistrar(1)).toBe("Registrar aporte");
    expect(rotuloDeRegistrar(3)).toBe("Registrar 3 aportes");
  });

  it("dice lo ya aportado este mes, sumado en la moneda del ingreso", () => {
    const con = destino({
      id: "a",
      tipo: "meta",
      moneda: "USD",
      aportes: [{ id: "t", monto: 10, moneda: "USD" }],
    });
    expect(yaAportado([con], "CRC", TASAS)).toBe(
      "Este mes ya aportaste ₡5.100 a tus fondos y metas.",
    );
    expect(yaAportado([destino({ id: "b", tipo: "meta" })], "CRC", TASAS)).toBeNull();
  });

  it("el resumen dice qué no se registra: los sobres juntos, o uno por uno si son todo el plan", () => {
    const destinos = [
      destino({ id: "comida", tipo: "sobre" }),
      destino({ id: "casa", tipo: "sobre" }),
      destino({ id: "viaje", tipo: "meta" }),
    ];
    const ingreso = { monto: 100, moneda: "CRC" };
    const textos = (montos: Record<string, number>) =>
      loQueNoSeRegistra(ingreso, destinos, montos, TASAS).map((x) => `${x.texto} ${x.monto}`);
    expect(textos({ comida: 40, casa: 20, viaje: 10 })).toEqual([
      "Tu plan para los sobres ₡60",
      "Sin asignar ₡30",
    ]);
    expect(textos({ comida: 80, casa: 20 })).toEqual(["Para comida ₡80", "Para casa ₡20"]);
  });
});

describe("la hoja", () => {
  const hoja = leer(`${M}/components/v2/repartir-ingreso-v2.tsx`);
  const tarjeta = leer(`${M}/components/v2/ingresos-para-repartir-v2.tsx`);

  it("guarda con la acción de siempre, en la moneda del destino y con la fecha de hoy", () => {
    expect(hoja).toMatch(
      // Con la guarda de repetidos (#1205, Tren 4).
      /sinRepetir\(addGoalContributionAction, \{\s*goalId: a\.id,\s*amount: a\.monto,\s*currency: a\.moneda,\s*contributionDate: datos\.hoyISO,\s*\}\)/,
    );
    // Ninguna otra acción: los límites de los sobres no se tocan.
    expect(hoja).not.toMatch(/setEnvelopeBudget|receivePartialIncome|addTransaction/);
  });

  it("no deja seguir pasado del ingreso ni registrar dos veces", () => {
    expect(hoja).toContain("disabled={estado.exceso > 0 || conError !== undefined}");
    expect(hoja).toContain("if (enCurso.current || !datos) return;");
  });

  it("solo usa clases del mockup, y sus lecturas no escriben", () => {
    for (const src of [hoja, tarjeta]) {
      expect(src).not.toMatch(/className="(?!mkv?-)/);
      expect(src).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
    }
    for (const archivo of ["dia-de-pago-datos.ts", "dia-de-pago-acciones.ts"])
      expect(leer(`${M}/lib/${archivo}`)).not.toMatch(
        /\.(insert|update|upsert|delete|rpc)\(|service-role/,
      );
  });
});

describe("la bandera", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("es estricta a «1» y nace apagada", () => {
    for (const valor of ["", "0", "true", "on"]) {
      vi.stubEnv("NEXT_PUBLIC_DIA_DE_PAGO", valor);
      expect(diaDePagoEnabled()).toBe(false);
    }
    vi.stubEnv("NEXT_PUBLIC_DIA_DE_PAGO", "1");
    expect(diaDePagoEnabled()).toBe(true);
    expect(leer("src/lib/banderas-de-produccion.ts")).not.toContain("DIA_DE_PAGO");
    expect(leer(".env.example")).toMatch(/^NEXT_PUBLIC_DIA_DE_PAGO=$/m);
  });

  it("en /m/ingresos todo se carga aparte, desde un componente de cliente", () => {
    const pagina = leer(`${M}/(app)/ingresos/page.tsx`);
    const aparte = [
      `${M}/components/v2/ingresos-para-repartir-aparte.tsx`,
      `${M}/(app)/ingresos/income-manager-aparte.tsx`,
    ];
    // La página solo conoce los cargadores: con el import directo, el código entra en su arranque.
    expect(pagina).not.toMatch(/from "[^"]*(ingresos-para-repartir-v2|repartir-ingreso-v2)"/);
    expect(pagina).not.toMatch(/from "\.\/income-manager"/);
    for (const archivo of aparte) {
      const src = leer(archivo);
      expect(src).toMatch(/^"use client";/);
      expect(src.match(/^import .*$/gm)).toEqual(['import dynamic from "next/dynamic";']);
    }
  });

  it("la hoja de la fuente avisa que guardó solo con la bandera, y la tarjeta es quien ofrece", () => {
    const fuente = leer(`${M}/components/v2/fuente-v2.tsx`);
    expect(fuente).toMatch(/if \(!diaDePagoEnabled\(\)\) return;[\s\S]*"ca:ingreso-anotado"/);
    expect(leer(`${M}/components/v2/ingresos-para-repartir-v2.tsx`)).toContain(
      'window.addEventListener("ca:ingreso-anotado"',
    );
  });
});
