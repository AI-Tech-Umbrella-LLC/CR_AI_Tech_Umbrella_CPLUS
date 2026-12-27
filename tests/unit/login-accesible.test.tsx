/**
 * El aviso de error de las pantallas de acceso web (`/login`, `/reset-password/nueva`):
 *
 *  - se anuncia: `role="alert"`, igual que en el alta y en el canje del enlace. Sin él, quien usa
 *    lector de pantalla toca «Entrar», no pasa nada y no se entera de por qué;
 *  - se lee: el texto del aviso va en `--warn-texto` sobre el tinte de siempre. Con `--warning`
 *    daba 3,24:1 en claro, por debajo del 4,5:1 de WCAG 1.4.3.
 *
 * El contraste se calcula con los valores que hay en `tokens.css`, no con una copia: si alguien
 * cambia un token, este caso se entera.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const MENSAJE = "Correo o contraseña incorrectos.";

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useActionState: () => [{ ok: false, message: MENSAJE }, () => {}, false],
}));
vi.mock("@/lib/auth/actions", () => ({
  signInAction: vi.fn(),
  requestPasswordResetAction: vi.fn(),
  updatePasswordAction: vi.fn(),
}));

import { LoginForm } from "@/components/auth/login-form";
import { UpdatePasswordForm } from "@/components/auth/reset-form";

describe("el aviso se anuncia a los lectores de pantalla", () => {
  const aviso = new RegExp(`<div class="auth-msg warn" role="alert">${MENSAJE}</div>`);

  it("/login", () => {
    expect(renderToStaticMarkup(<LoginForm />)).toMatch(aviso);
  });

  it("contraseña nueva (UpdatePasswordForm)", () => {
    expect(renderToStaticMarkup(<UpdatePasswordForm />)).toMatch(aviso);
  });
});

// ── Contraste, con los valores de tokens.css ────────────────────────────────────────────────

const TOKENS = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8");
const AUTH = readFileSync(join(process.cwd(), "src/styles/modules/auth.css"), "utf8");

/** El corte va por la regla, no por la primera mención (hay una en un comentario). */
const CORTE = TOKENS.search(/^\[data-theme="dark"\]\s*\{/m);
const BLOQUES = { claro: TOKENS.slice(0, CORTE), oscuro: TOKENS.slice(CORTE) };

type RGB = [number, number, number];

/** Un token con su valor literal, siguiendo un `var()` si lo hay (primero en el tema, después en claro). */
function valor(nombre: string, bloque: string): string {
  const m = bloque.match(new RegExp(`\\n\\s*${nombre}:\\s*([^;]+);`));
  const crudo =
    m?.[1]?.trim() ?? BLOQUES.claro.match(new RegExp(`\\n\\s*${nombre}:\\s*([^;]+);`))?.[1]?.trim();
  expect(crudo, `no se encontró ${nombre}`).toBeDefined();
  const ref = crudo!.match(/^var\((--[\w-]+)\)$/);
  return ref ? valor(ref[1]!, bloque) : crudo!;
}

const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
function rgba(s: string): { c: RGB; a: number } {
  const m = s.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/);
  expect(m, `no es rgba: ${s}`).not.toBeNull();
  return { c: [Number(m![1]), Number(m![2]), Number(m![3])], a: Number(m![4]) };
}
const canal = (v: number) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
};
const lum = ([r, g, b]: RGB) => 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
const contraste = (a: RGB, b: RGB) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return ((x as number) + 0.05) / ((y as number) + 0.05);
};

/** La regla general, que usan muchas pantallas, y la que cambia el texto solo en las de acceso. */
const GENERAL = AUTH.match(/^\.auth-msg\.warn\s*\{([^}]*)\}/m)?.[1] ?? "";
const DE_ACCESO = AUTH.match(/^\.auth-card \.auth-msg\.warn\s*\{([^}]*)\}/m)?.[1] ?? "";
const colorDe = (regla: string) => regla.match(/(?:^|\s)color:\s*var\((--[\w-]+)\)/)?.[1];

/** Qué color de texto y qué fondo usa el aviso en las pantallas de acceso. */
function reglaWarn(): { color: string; fondo: string } {
  const color = colorDe(DE_ACCESO);
  const fondo = GENERAL.match(/background:\s*var\((--[\w-]+)\)/)?.[1];
  expect(color && fondo, "las reglas de .auth-msg.warn cambiaron de forma").toBeTruthy();
  return { color: color!, fondo: fondo! };
}

describe("el texto del aviso llega a 4,5:1 sobre su tinte", () => {
  it("auth.css usa --warn-texto para el texto y deja el fondo como estaba", () => {
    expect(reglaWarn()).toEqual({ color: "--warn-texto", fondo: "--warning-soft" });
  });

  it("los avisos de las demás pantallas no cambian", () => {
    expect(colorDe(GENERAL)).toBe("--warning");
  });

  for (const tema of ["claro", "oscuro"] as const) {
    it(`en ${tema}`, () => {
      const bloque = BLOQUES[tema];
      const { color, fondo } = reglaWarn();
      const superficie = hex(valor("--surface", bloque)); // .auth-card pinta sobre --surface
      const { c, a } = rgba(valor(fondo, bloque));
      const tinte = c.map((v, i) => Math.round(v * a + superficie[i]! * (1 - a))) as RGB;
      const razon = contraste(hex(valor(color, bloque)), tinte);
      expect(razon).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("el color anterior no llegaba en claro (la prueba no pasa en vacío)", () => {
    const bloque = BLOQUES.claro;
    const superficie = hex(valor("--surface", bloque));
    const { c, a } = rgba(valor("--warning-soft", bloque));
    const tinte = c.map((v, i) => Math.round(v * a + superficie[i]! * (1 - a))) as RGB;
    expect(contraste(hex(valor("--warning", bloque)), tinte)).toBeLessThan(4.5);
  });
});
