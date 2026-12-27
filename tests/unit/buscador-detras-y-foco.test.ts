/** El buscador en la computadora: un solo anillo de foco, y la barra lateral entera detrás. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const leer = (ruta: string) => readFileSync(`src/app/(mobile)/m/${ruta}`, "utf8");

it("lo que va fijo sobre la barra lateral se achica con ella", () => {
  const detras = leer("components/v2/detras.ts");
  expect(detras).toContain('".m-shell .ms2-buscar"');
  expect(detras).toContain('".m-shell .ms2-cuenta"');
});

it("la regla que apaga el anillo de adentro le gana a la de foco de todo el shell", () => {
  expect(leer("sistema-v2.css")).toMatch(
    /\.m-shell \.mks-paleta \.mks-paleta-campo input:is\(:focus, :focus-visible\) \{\s+outline: none;/,
  );
});
