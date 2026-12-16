/**
 * Regex que se trababan con entradas armadas a propósito (CodeQL js/polynomial-redos y
 * js/double-escaping). Antes del arreglo, un mensaje de chat VÁLIDO de 2000 caracteres
 * («que gastos tengo en x» + espacios + «y») tenía el servidor ~10 s en `matchIntent`.
 * Los topes de tiempo son holgados a propósito (CI es más lento): el caso malo tardaba segundos.
 */
import { describe, expect, it } from "vitest";
import {
  extractAffordDesc,
  extractSobreMencionado,
  extractSobreReportado,
  extractTerminoGasto,
  matchIntent,
} from "@/lib/ai/router";
import { stripHtml } from "@/lib/ingestion/email/mime";
import { normalizarMontoTexto } from "@/lib/parse-monto";

const MAX_CHAT = 2000; // tope de `chatRequestSchema.message`
const conEspacios = (inicio: string, fin: string) =>
  inicio + " ".repeat(MAX_CHAT - inicio.length - fin.length) + fin;

function ms(fn: () => unknown): number {
  const t0 = performance.now();
  fn();
  return performance.now() - t0;
}

describe("router: rachas de espacios en un mensaje de 2000 caracteres", () => {
  const casos: [string, (s: string) => unknown, string][] = [
    ["matchIntent", (s) => matchIntent(s), "que gastos tengo en x"],
    ["extractTerminoGasto", extractTerminoGasto, "gaste en x"],
    ["extractSobreMencionado", extractSobreMencionado, "transacciones de x"],
    ["extractSobreReportado", extractSobreReportado, "que gastos tengo en x"],
    ["extractAffordDesc", extractAffordDesc, "me puedo comprar x"],
  ];
  for (const [nombre, fn, inicio] of casos) {
    it(`${nombre} responde rápido`, () => {
      expect(ms(() => fn(conEspacios(inicio, "y")))).toBeLessThan(500);
      expect(ms(() => fn(conEspacios(inicio, "de")))).toBeLessThan(500);
    });
  }

  it("una racha de espacios dentro del término no cambia lo que se extrae", () => {
    expect(extractTerminoGasto("cuanto gasté en  uber   la semana pasada")).toBe(
      extractTerminoGasto("cuanto gasté en uber la semana pasada"),
    );
    expect(extractSobreMencionado("gastos de   restaurantes  del mes pasado")).toBe("restaurantes");
  });
});

describe("stripHtml: correo armado para trabar la ingesta", () => {
  it("muchas aperturas <style> sin cierre no lo vuelven cuadrático", () => {
    const html = "<style>".repeat(40_000) + "<p>hola</p>";
    expect(ms(() => stripHtml(html))).toBeLessThan(500);
  });

  it("muchos <!-- sin cierre tampoco", () => {
    expect(ms(() => stripHtml("<!--".repeat(50_000)))).toBeLessThan(500);
  });

  it("un <head> sin cerrar (el HTML lo permite) no se come el cuerpo", () => {
    expect(stripHtml("<head><title>x</title><p>Compra por ₡5.000</p>")).toContain(
      "Compra por ₡5.000",
    );
  });

  it("sigue quitando los bloques cerrados, con o sin mayúsculas", () => {
    expect(stripHtml("<STYLE>a{b:c}</style ><p>hola</p><script>x()</script>")).toBe("hola");
  });

  it("&amp; se decodifica una sola vez", () => {
    expect(stripHtml("<p>&amp;lt;b&amp;gt;</p>")).toBe("&lt;b&gt;");
    expect(stripHtml("<p>A &amp; B &lt; C</p>")).toBe("A & B < C");
  });
});

describe("normalizarMontoTexto: entradas largas", () => {
  it("un paréntesis abierto seguido de muchos espacios", () => {
    expect(ms(() => normalizarMontoTexto("(" + " ".repeat(50_000) + "x"))).toBeLessThan(500);
  });

  it("una racha larga de separadores", () => {
    expect(ms(() => normalizarMontoTexto(",".repeat(50_000) + "1"))).toBeLessThan(500);
  });

  it("mantiene la notación contable y el recorte de separadores finales", () => {
    expect(normalizarMontoTexto("(1.234,56)")).toBe("-1234.56");
    expect(normalizarMontoTexto("12,444.00,")).toBe("12444.00");
  });
});
