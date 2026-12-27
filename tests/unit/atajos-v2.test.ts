/**
 * Atajos de teclado del shell v2 (doc 22, M6 · paso 16 · PR 4). Lo que hay que demostrar:
 * que «N» y «?» solo actúan fuera de los campos y sin una hoja abierta, que cada botón con atajo
 * lo declara y que la lista se puede abrir sin teclado (desde la paleta).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  atajoDeTecla,
  estaEscribiendo,
  listaDeAtajos,
  type TeclaPulsada,
} from "../../src/app/(mobile)/m/lib/atajos-v2";
import { RUTA_ATAJOS, construirItemsV2 } from "../../src/lib/command-palette/items-v2";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const M = "src/app/(mobile)/m/";
const tecla = (key: string, extra: Partial<TeclaPulsada> = {}): TeclaPulsada => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  escribiendo: false,
  conDialogo: false,
  ...extra,
});

describe("las teclas sueltas", () => {
  it("«N» registra y «?» muestra los atajos", () => {
    expect(atajoDeTecla(tecla("n"))).toBe("registrar");
    expect(atajoDeTecla(tecla("N"))).toBe("registrar");
    expect(atajoDeTecla(tecla("?"))).toBe("atajos");
    expect(atajoDeTecla(tecla("k"))).toBeNull();
  });

  it("mientras se escribe, con una hoja abierta o con ⌘, Ctrl o Alt, son letras", () => {
    for (const extra of [
      { escribiendo: true },
      { conDialogo: true },
      { metaKey: true },
      { ctrlKey: true },
      { altKey: true },
    ]) {
      expect(atajoDeTecla(tecla("n", extra))).toBeNull();
      expect(atajoDeTecla(tecla("?", extra))).toBeNull();
    }
  });

  it("sabe cuándo el foco está en un campo de texto", () => {
    const nodo = (enCampo: boolean, editable = false) =>
      ({
        isContentEditable: editable,
        closest: () => (enCampo ? {} : null),
      }) as unknown as EventTarget;
    expect(estaEscribiendo(nodo(true))).toBe(true);
    expect(estaEscribiendo(nodo(false, true))).toBe(true);
    expect(estaEscribiendo(nodo(false))).toBe(false);
    expect(estaEscribiendo(null)).toBe(false);
    expect(estaEscribiendo({} as EventTarget)).toBe(false);
  });
});

describe("la lista y cómo se llega a ella", () => {
  it("dice ⌘K en el Mac y Ctrl K en el resto, y nombra cada atajo", () => {
    expect(listaDeAtajos(true)[0]?.teclas).toEqual(["⌘", "K"]);
    expect(listaDeAtajos(false)[0]?.teclas).toEqual(["Ctrl", "K"]);
    expect(listaDeAtajos(true).map((a) => a.teclas.join(""))).toEqual(["⌘K", "N", "?", "Esc"]);
  });

  it("la paleta la ofrece, así que no hace falta teclado para encontrarla", () => {
    const item = construirItemsV2(true).find((i) => i.ruta === RUTA_ATAJOS);
    expect(item?.etiqueta).toBe("Ver los atajos de teclado");
    expect(leer(M + "components/sistema/paleta-v2.tsx")).toContain("EVENTO_ATAJOS");
  });

  it("el «+» y el botón de buscar declaran su atajo", () => {
    expect(leer(M + "components/v2/boton-registrar-v2.tsx")).toContain('atajo="N"');
    expect(leer(M + "components/form-kit/fab.tsx")).toContain("aria-keyshortcuts={atajo}");
    expect(leer(M + "components/buscar-v2.tsx")).toContain('aria-keyshortcuts="Meta+K Control+K"');
  });

  it("la lista y la paleta se cargan aparte: no pesan en el arranque", () => {
    const buscar = leer(M + "components/buscar-v2.tsx");
    expect(buscar).toMatch(/dynamic\(\s*\(\) => import\("\.\/sistema\/atajos-hoja-v2"\)/);
    expect(buscar).not.toMatch(/^import .*atajos-hoja-v2/m);
    expect(buscar).not.toMatch(/^import .*sistema\/paleta-v2/m);
  });
});
