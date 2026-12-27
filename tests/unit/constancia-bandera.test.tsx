/**
 * NEXT_PUBLIC_CONSTANCIA apagada = la app de siempre: el mismo marcado, ninguna consulta, ningún JS
 * de más y «Hoy no gasté» por el camino que ya tenía.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/m" }));

const m = vi.hoisted(() => ({
  leer: vi.fn(async () => null),
  silenciar: vi.fn(async () => {}),
  programar: vi.fn(),
  anotar: vi.fn(async () => {}),
}));
vi.mock("@/lib/constancia/leer", () => ({ leerConstancia: m.leer }));
vi.mock("@/lib/constancia/hoy-no-gaste", () => ({ anotarHoyNoGaste: m.anotar }));
vi.mock("@/lib/rhythm/rhythm-service", () => ({ silenciarNudgeHoy: m.silenciar }));
vi.mock("@/lib/product-events", () => ({ programarEventoDeSesion: m.programar }));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { constanciaEnabled } from "@/lib/flags";
import { dismissRhythmNudgeAction } from "@/lib/rhythm/actions";
import { calcularLibreParaGastar } from "@/modules/financial-base/engine/free-to-spend";

import { HoyPanelV2 } from "../../src/app/(mobile)/m/components/v2/hoy-panel-v2";
import { ConstanciaDeHoy } from "../../src/app/(mobile)/m/components/v2/constancia-de-hoy";

const APAGADA = [undefined, "", "0", "true", "si", " 1"];

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllEnvs());

const panel = () => {
  // En una variable, y no directo en la llamada: `porRevisar` llega a la pantalla con W-9 (#1199), y
  // así esta prueba compila con y sin ese cambio.
  const props = {
    libre: calcularLibreParaGastar({
      moneda: "CRC",
      diasDelMes: 31,
      hoy: 10,
      ingresoEsperado: 1_000_000,
      presupuestoGasto: 600_000,
      compromisos: [],
      gastos: [{ dia: 3, valor: 120_000 }],
    }),
    hoyISO: "2026-12-10",
    inicial: "A",
    accion: null,
    porRevisar: { pagos: [], sobres: [] },
  };
  return HoyPanelV2(props);
};

/** ¿El árbol que devuelve la pantalla monta el chip? Sin pintarlo: lee la base. */
function montaElChip(nodo: ReactNode): boolean {
  return Children.toArray(nodo).some((n) => {
    if (!isValidElement<{ children?: ReactNode; derecha?: ReactNode }>(n)) return false;
    return (
      n.type === ConstanciaDeHoy || montaElChip(n.props.children) || montaElChip(n.props.derecha)
    );
  });
}

describe("la bandera", () => {
  it.each(APAGADA)("%j la deja apagada", (valor) => {
    vi.stubEnv("NEXT_PUBLIC_CONSTANCIA", valor);
    expect(constanciaEnabled()).toBe(false);
  });
  it("solo «1» la enciende", () => {
    vi.stubEnv("NEXT_PUBLIC_CONSTANCIA", "1");
    expect(constanciaEnabled()).toBe(true);
  });
});

describe("Hoy", () => {
  it.each(APAGADA)("apagada (%j): ni el chip ni su consulta", (valor) => {
    vi.stubEnv("NEXT_PUBLIC_CONSTANCIA", valor);
    expect(montaElChip(panel())).toBe(false);
    const html = renderToStaticMarkup(panel());
    expect(html).not.toMatch(/constancia/i);
    // La cabecera, tal cual era: buscar (Tren 4), el ojo de los montos y el botón de cuenta, y nada más.
    expect(html).toMatch(
      /<div class="mk-r"><button [^>]*data-buscar-hoy[^>]*>.*?<\/button><button [^>]*data-ojo-de-montos[^>]*>.*?<\/button><a class="mk-ib mk-av"[^>]*>A<\/a><\/div>/,
    );
    expect(m.leer).not.toHaveBeenCalled();
  });

  it("encendida: monta el chip, y si no se pudo leer no pinta nada", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONSTANCIA", "1");
    expect(montaElChip(panel())).toBe(true);
    expect(await ConstanciaDeHoy()).toBeNull();
    expect(m.leer).toHaveBeenCalledTimes(1);
  });
});

describe("«Hoy no gasté»", () => {
  const EVENTO = { kind: "aviso_respondido", aviso: "registro_diario", respuesta: "descartar" };

  it("apagada: el evento va después de responder, como siempre, y nada se repinta", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONSTANCIA", "");
    expect(await dismissRhythmNudgeAction("registro_diario", "descartar")).toEqual({ ok: true });
    expect(m.programar.mock.calls).toEqual([[EVENTO]]);
    expect(m.anotar).not.toHaveBeenCalled();
  });

  it("encendida: se escribe antes de responder, una sola vez", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONSTANCIA", "1");
    expect(await dismissRhythmNudgeAction("registro_diario", "descartar")).toEqual({ ok: true });
    expect(m.anotar).toHaveBeenCalledTimes(1);
    expect(m.programar).not.toHaveBeenCalled();
  });

  it("encendida: cerrar el aviso, «Registrar un gasto» y los otros avisos siguen igual", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONSTANCIA", "1");
    await dismissRhythmNudgeAction("registro_diario", "cerrar");
    await dismissRhythmNudgeAction("registro_diario", "cta");
    await dismissRhythmNudgeAction("cierre_mes", "descartar");
    expect(m.anotar).not.toHaveBeenCalled();
    expect(m.programar).toHaveBeenCalledTimes(3);
  });

  it("encendida y si falla al anotar: el aviso igual queda silenciado", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONSTANCIA", "1");
    m.anotar.mockRejectedValueOnce(new Error("sin base"));
    expect(await dismissRhythmNudgeAction("registro_diario", "descartar")).toEqual({ ok: true });
    expect(m.silenciar).toHaveBeenCalledWith("registro_diario");
  });
});

it("el chip y su hoja solo se cargan con import dinámico: no entran en el arranque de ninguna ruta", () => {
  const src = path.resolve(__dirname, "../../src");
  const quienes = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f))
    .flatMap((f) =>
      readFileSync(path.join(src, f), "utf8")
        .split("\n")
        .filter((l) => /components\/v2\/constancia-v2"|"\.\/constancia-v2"/.test(l))
        .map((l) => [path.basename(f), l.trim()]),
    );
  expect(quienes).toEqual([["constancia-perezosa.tsx", expect.stringContaining('import("./')]]);
});
