/**
 * La regla del botón Atrás de Android (A-21). Lo que tiene que hacer bien:
 *
 *  1. Desde el login, Atrás SALE de la app (con doble toque). Antes volvía a `/m`, la
 *     guarda de sesión lo mandaba al login otra vez, y nunca se podía salir.
 *  2. Registro y restablecimiento vuelven al login, no a `/m`.
 *  3. Con sesión, todo sigue como estaba: el inicio es `/m`.
 */
import { describe, it, expect } from "vitest";

import { decidirAtras, inicioDe, MARGEN_SALIDA_MS } from "@/app/(mobile)/m/lib/android-atras";

/** Un primer toque: el anterior quedó muy atrás (el ref arranca en 0). */
const PRIMER_TOQUE = Date.now();

describe("inicioDe", () => {
  it("las pantallas sin sesión tienen el login como inicio", () => {
    expect(inicioDe("/m/login")).toBe("/m/login");
    expect(inicioDe("/m/signup")).toBe("/m/login");
    expect(inicioDe("/m/reset-password")).toBe("/m/login");
  });

  it("todo lo demás, `/m`", () => {
    expect(inicioDe("/m")).toBe("/m");
    expect(inicioDe("/m/gastos")).toBe("/m");
    expect(inicioDe("/m/perfil/plan")).toBe("/m");
  });

  it("compara segmentos enteros, no prefijos de texto", () => {
    expect(inicioDe("/m/login-algo")).toBe("/m");
    expect(inicioDe("/m/signup/paso")).toBe("/m/login");
  });
});

describe("sin plan, /m/sin-plan es su propio inicio", () => {
  it("inicioDe", () => {
    expect(inicioDe("/m/sin-plan")).toBe("/m/sin-plan");
  });

  it("no va a `/m` (la navegación suave saltaría el muro de plan del layout): avisa y sale", () => {
    for (const canGoBack of [false, true]) {
      expect(decidirAtras({ pathname: "/m/sin-plan", canGoBack, msDesdeUltimoToque: 1e9 })).toEqual(
        { tipo: "avisar-salida" },
      );
      expect(decidirAtras({ pathname: "/m/sin-plan", canGoBack, msDesdeUltimoToque: 500 })).toEqual(
        { tipo: "salir" },
      );
    }
  });
});

describe("decidirAtras", () => {
  it("en el login, el primer toque avisa y el segundo sale (A-21)", () => {
    expect(
      decidirAtras({ pathname: "/m/login", canGoBack: true, msDesdeUltimoToque: PRIMER_TOQUE }),
    ).toEqual({ tipo: "avisar-salida" });
    expect(
      decidirAtras({ pathname: "/m/login", canGoBack: true, msDesdeUltimoToque: 800 }),
    ).toEqual({ tipo: "salir" });
  });

  it("en el login, aunque haya historial, no vuelve atrás: el historial lleva a `/m` y de ahí al login", () => {
    expect(
      decidirAtras({ pathname: "/m/login", canGoBack: true, msDesdeUltimoToque: PRIMER_TOQUE })
        .tipo,
    ).not.toBe("atras");
  });

  it("un segundo toque fuera de la ventana vuelve a avisar", () => {
    expect(
      decidirAtras({
        pathname: "/m/login",
        canGoBack: false,
        msDesdeUltimoToque: MARGEN_SALIDA_MS,
      }),
    ).toEqual({ tipo: "avisar-salida" });
  });

  it("en registro y restablecimiento, con historial, vuelve en el historial", () => {
    for (const pathname of ["/m/signup", "/m/reset-password"]) {
      expect(decidirAtras({ pathname, canGoBack: true, msDesdeUltimoToque: PRIMER_TOQUE })).toEqual(
        {
          tipo: "atras",
        },
      );
    }
  });

  it("en registro y restablecimiento, sin historial, va al login y no a `/m`", () => {
    for (const pathname of ["/m/signup", "/m/reset-password"]) {
      expect(
        decidirAtras({ pathname, canGoBack: false, msDesdeUltimoToque: PRIMER_TOQUE }),
      ).toEqual({
        tipo: "ir",
        destino: "/m/login",
      });
    }
  });

  it("con sesión no cambia: fuera de `/m` vuelve o va a `/m`, y en `/m` sale con doble toque", () => {
    expect(
      decidirAtras({ pathname: "/m/gastos", canGoBack: true, msDesdeUltimoToque: PRIMER_TOQUE }),
    ).toEqual({ tipo: "atras" });
    expect(
      decidirAtras({ pathname: "/m/gastos", canGoBack: false, msDesdeUltimoToque: PRIMER_TOQUE }),
    ).toEqual({ tipo: "ir", destino: "/m" });
    expect(
      decidirAtras({ pathname: "/m", canGoBack: true, msDesdeUltimoToque: PRIMER_TOQUE }),
    ).toEqual({
      tipo: "avisar-salida",
    });
    expect(decidirAtras({ pathname: "/m", canGoBack: true, msDesdeUltimoToque: 500 })).toEqual({
      tipo: "salir",
    });
  });

  it("un toque reciente fuera del inicio no sale: solo cuenta en el inicio", () => {
    expect(
      decidirAtras({ pathname: "/m/signup", canGoBack: false, msDesdeUltimoToque: 300 }),
    ).toEqual({
      tipo: "ir",
      destino: "/m/login",
    });
  });
});
