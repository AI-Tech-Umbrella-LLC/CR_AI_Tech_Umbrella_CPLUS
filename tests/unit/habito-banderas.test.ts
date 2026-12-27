/**
 * Las banderas de la serie Hábito se declaran igual y en los mismos lugares. Cada una llegó en su
 * propio PR: si al combinarlos se pierde una declaración, la app sigue andando y nadie se entera
 * hasta que una bandera apagada suma peso, o hasta que una captura no dice con qué se compiló.
 */
import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  capsulasEnabled,
  constanciaEnabled,
  diaDePagoEnabled,
  ritualCierreEnabled,
  rutaEnabled,
  tuSemanaEnabled,
} from "@/lib/flags";
import { BANDERAS_UI } from "@/lib/qa/banderas";

const leer = (ruta: string) => readFileSync(ruta, "utf8");

afterEach(() => vi.unstubAllEnvs());

describe.each([
  ["NEXT_PUBLIC_CONSTANCIA", constanciaEnabled],
  ["NEXT_PUBLIC_TU_SEMANA", tuSemanaEnabled],
  ["NEXT_PUBLIC_RITUAL_CIERRE", ritualCierreEnabled],
  ["NEXT_PUBLIC_DIA_DE_PAGO", diaDePagoEnabled],
  ["NEXT_PUBLIC_CAPSULAS", capsulasEnabled],
  ["NEXT_PUBLIC_RUTA", rutaEnabled],
])("%s", (nombre, encendida) => {
  it("es estricta a «1»", () => {
    for (const valor of ["", "0", "true"]) {
      vi.stubEnv(nombre, valor);
      expect(encendida()).toBe(false);
    }
    vi.stubEnv(nombre, "1");
    expect(encendida()).toBe(true);
  });

  it("está declarada, vacía, en los cuatro lugares, y producción no la enciende sola", () => {
    expect(leer(".env.example")).toMatch(new RegExp(`^${nombre}=$`, "m"));
    expect(leer("next.config.ts")).toContain(`"${nombre}"`);
    expect(BANDERAS_UI).toContain(nombre);
    expect(leer("src/lib/banderas-de-produccion.ts")).not.toContain(nombre);
  });
});
