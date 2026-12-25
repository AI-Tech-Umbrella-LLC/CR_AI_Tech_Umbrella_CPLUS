/**
 * Control de texto visible (scripts/calidad/revisar-texto.mjs): lo que bloquea, lo que solo
 * avisa y, sobre todo, lo que NO debe marcar (notación financiera y puntuación legítima).
 */
import { describe, expect, it } from "vitest";

import {
  alcanceTexto,
  extraerTextos,
  revisarArchivoTexto,
  revisarTexto,
} from "../../scripts/calidad/revisar-texto.mjs";

const reglas = (t: string) => revisarTexto(t).map((h: { regla: string; nivel: string }) => `${h.nivel}:${h.regla}`);
const enArchivo = (codigo: string, archivo = "src/app/(mobile)/m/components/v2/x-v2.tsx") =>
  revisarArchivoTexto(archivo, codigo).map((h: { regla: string; nivel: string }) => `${h.nivel}:${h.regla}`);

describe("no marca notación financiera ni puntuación válida", () => {
  it.each([
    "₡1.250,50 · mensual",
    "−₡642.430 operativo",
    "≈ ₡2,9 M estimado",
    "5,2 %",
    "$2.018",
    "De 1–3 meses",
    "—",
    "«Libre para gastar»",
    "Cargando…",
    "© 2026 CARTERA+",
    "Tenés 3 metas activas",
    "Revisá tu plan",
    "La app crea tu presupuesto",
    "Todo el mes, todos los sobres",
    "¡Listo! Guardamos el aporte",
    "Terminaste de pagar la tarjeta.",
  ])("«%s» pasa", (t) => {
    expect(reglas(t).filter((r) => r.startsWith("BLOQUEA"))).toEqual([]);
  });
});

describe("bloquea", () => {
  it.each([
    ["Vas bien 🎉", "BLOQUEA:emoji"],
    ["Tienes 3 metas", "BLOQUEA:tuteo"],
    ["¿Puedes revisar esto?", "BLOQUEA:tuteo"],
    ["Regístrate gratis", "BLOQUEA:tuteo"],
    ["Lorem ipsum dolor", "BLOQUEA:relleno"],
    ["Pendiente TODO", "BLOQUEA:relleno"],
    ["¡Increíble! Ahorraste", "BLOQUEA:festejo"],
  ])("«%s» → %s", (t, regla) => {
    expect(reglas(t)).toContain(regla);
  });
});

describe("solo avisa (no bloquea)", () => {
  it.each([
    ["Activo · cada mes · fijo", "AVISO:separadores"],
    ["Gasto — ingreso del mes", "AVISO:raya"],
    ["Ver más →", "AVISO:flecha"],
  ])("«%s» → %s", (t, regla) => {
    const r = reglas(t);
    expect(r).toContain(regla);
    expect(r.filter((x) => x.startsWith("BLOQUEA"))).toEqual([]);
  });
});

describe("solo mira lo que ve la persona", () => {
  it("texto JSX, atributos de texto, props de texto y cadenas de copia", () => {
    const codigo = [
      'export function X({ n }: { n: number }) {',
      '  const vacio = { titulo: "Todavía no tienes metas" };',
      '  return (',
      '    <Hoja titulo="Regístrate" aria-label="Puedes cerrar">',
      "      <p>Tienes {n} metas</p>",
      "      <p>{`Eres el número ${n}`}</p>",
      "    </Hoja>",
      "  );",
      "}",
    ].join("\n");
    expect(enArchivo(codigo).filter((r) => r === "BLOQUEA:tuteo")).toHaveLength(5);
  });

  it("ignora comentarios, clases, imports, logs, errores, tipos y comparaciones", () => {
    const codigo = [
      '"use client";',
      'import { tienes } from "./tienes";',
      "// Tienes que revisar esto 🎉",
      'type Estado = "tienes" | "puedes";',
      "export function X({ e }: { e: Estado }) {",
      '  console.log("Tienes un error");',
      '  if (e === "tienes") throw new Error("Puedes fallar");',
      '  const m = { "tienes": 1 };',
      '  return <div className="uppercase tienes" data-x="puedes" href="#tienes" />;',
      "}",
    ].join("\n");
    expect(enArchivo(codigo)).toEqual([]);
  });

  it("con líneas agregadas, solo revisa lo nuevo (lo heredado no bloquea)", () => {
    const codigo = ["<>", "  <p>Tienes una meta</p>", "  <p>Tenés dos metas</p>", "  <p>Puedes más</p>", "</>"].join("\n");
    const nuevas = revisarArchivoTexto("src/components/x.tsx", codigo, new Set([4]));
    expect(nuevas.map((h: { linea: number }) => h.linea)).toEqual([4]);
  });

  it("alcance: interfaz y módulos de textos, no pruebas, no prompts de IA, no /dev", () => {
    expect(alcanceTexto("src/components/ui/boton.tsx")).toBe(true);
    expect(alcanceTexto("src/app/(mobile)/m/lib/flujo-gastos-v2.ts")).toBe(true);
    expect(alcanceTexto("src/lib/rhythm/nudge-copy.ts")).toBe(true);
    expect(alcanceTexto("src/lib/ai/prompts/sistema.tsx")).toBe(false);
    expect(alcanceTexto("src/app/dev/ui/page.tsx")).toBe(false);
    expect(alcanceTexto("tests/unit/x.test.tsx")).toBe(false);
    expect(alcanceTexto("src/lib/format.ts")).toBe(false);
  });

  it("un texto JSX de varias líneas se ubica en la línea donde empieza el texto", () => {
    const t = extraerTextos("<p>\n  Hola\n  mundo\n</p>", "a.tsx");
    expect(t[0]).toMatchObject({ texto: "Hola mundo", linea: 2 });
  });
});
