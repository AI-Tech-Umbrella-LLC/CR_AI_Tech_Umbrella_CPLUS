import { describe, it, expect } from "vitest";
import { AUSENCIA_MINIMA_MS, debeReevaluar, sePuedePintar } from "@/lib/rhythm/reanudar";

// Al volver a la app el aviso del ritmo se consulta otra vez, pero solo tras un minuto fuera, y
// lo que llega no puede revivir un aviso que la persona respondió mientras la consulta viajaba.

describe("debeReevaluar", () => {
  const salida = 1_000_000;

  it("el umbral es exacto: 60 s consulta, 59 999 ms no", () => {
    expect(AUSENCIA_MINIMA_MS).toBe(60_000);
    expect(debeReevaluar(salida, salida + 60_000)).toBe(true);
    expect(debeReevaluar(salida, salida + 59_999)).toBe(false);
    expect(debeReevaluar(salida, salida + 3 * 60 * 60 * 1000)).toBe(true);
  });

  it("un regreso sin salida previa no consulta", () => {
    expect(debeReevaluar(null, salida)).toBe(false);
    expect(debeReevaluar(null, salida + 10 * 60_000)).toBe(false);
  });

  it("un reloj que va para atrás no consulta", () => {
    expect(debeReevaluar(salida, salida - 120_000)).toBe(false);
  });
});

describe("sePuedePintar", () => {
  const base = { consultaIniciada: 5, silenciosEnVueloAlIniciar: 0, ultimaRespuesta: null };

  it("sin respuestas en la sesión, lo que llega se pinta", () => {
    expect(sePuedePintar({ ...base, hayAviso: true })).toBe(true);
  });

  it("respondió mientras la consulta iba en camino: el aviso no reaparece", () => {
    // La consulta salió en la marca 5 y la persona tocó la X en la 6.
    expect(sePuedePintar({ ...base, hayAviso: true, ultimaRespuesta: 6 })).toBe(false);
  });

  it("la consulta salió con el silenciado todavía en vuelo: no se pinta", () => {
    // Respondió en la 4 (antes de la consulta), pero el silenciado no había terminado.
    expect(
      sePuedePintar({ ...base, hayAviso: true, ultimaRespuesta: 4, silenciosEnVueloAlIniciar: 1 }),
    ).toBe(false);
  });

  it("la consulta salió después de que el silenciado terminó: se pinta", () => {
    expect(sePuedePintar({ ...base, hayAviso: true, ultimaRespuesta: 4 })).toBe(true);
  });

  it("un resultado sin aviso siempre se aplica: quitar no revive nada", () => {
    expect(sePuedePintar({ ...base, hayAviso: false, ultimaRespuesta: 6 })).toBe(true);
    expect(sePuedePintar({ ...base, hayAviso: false, silenciosEnVueloAlIniciar: 2 })).toBe(true);
  });
});
