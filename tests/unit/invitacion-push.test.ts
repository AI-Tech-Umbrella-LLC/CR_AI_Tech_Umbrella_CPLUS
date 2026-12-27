/**
 * Cuándo se ofrece la invitación a los avisos push (`lib/invitacion-push`). La tabla completa de la
 * regla, con el reloj por parámetro, y la costura con RegistrarV2: el evento que emite al guardar un
 * gasto es el que escucha la invitación.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  ESPERA_TRAS_AHORA_NO_MS,
  EVENTO_GASTO_ANOTADO,
  HISTORIAL_VACIO,
  INVITACION,
  debeOfrecerse,
  leerHistorial,
  trasAhoraNo,
  trasSi,
  type Situacion,
} from "../../src/app/(mobile)/m/lib/invitacion-push";

const AHORA = Date.UTC(2026, 11, 24, 15, 0, 0);
const DIA = 24 * 60 * 60 * 1000;

const situacion = (o: Partial<Situacion> = {}): Situacion => ({
  bandera: true,
  plugin: true,
  telefono: "apagado",
  historial: HISTORIAL_VACIO,
  otraHoja: false,
  avisoDelRitmo: false,
  ahora: AHORA,
  ...o,
});

describe("la regla", () => {
  it.each<[string, Partial<Situacion>, boolean]>([
    ["la primera vez, con todo a favor", {}, true],
    ["sin bandera", { bandera: false }, false],
    ["sin plugin", { plugin: false }, false],
    ["este teléfono ya avisa", { telefono: "activo" }, false],
    ["el permiso está negado", { telefono: "denegado" }, false],
    ["hay otra hoja abierta", { otraHoja: true }, false],
    ["el aviso del ritmo está a la vista", { avisoDelRitmo: true }, false],
    ["ya dijo que sí", { historial: { noes: 0, ultimoNo: null, aceptada: true } }, false],
    [
      "un «Ahora no» hace 29 días",
      { historial: { noes: 1, ultimoNo: AHORA - 29 * DIA, aceptada: false } },
      false,
    ],
    [
      "un «Ahora no» hace 30 días justos",
      { historial: { noes: 1, ultimoNo: AHORA - ESPERA_TRAS_AHORA_NO_MS, aceptada: false } },
      true,
    ],
    [
      "un «Ahora no» hace 90 días",
      { historial: { noes: 1, ultimoNo: AHORA - 90 * DIA, aceptada: false } },
      true,
    ],
    [
      "dos «Ahora no», aunque haya pasado un año",
      { historial: { noes: 2, ultimoNo: AHORA - 365 * DIA, aceptada: false } },
      false,
    ],
  ])("%s → %s", (_, o, esperado) => {
    expect(debeOfrecerse(situacion(o))).toBe(esperado);
  });

  it("otra hoja o el aviso del ritmo no gastan el intento: la próxima vez se ofrece", () => {
    expect(debeOfrecerse(situacion({ otraHoja: true }))).toBe(false);
    expect(debeOfrecerse(situacion({ avisoDelRitmo: true }))).toBe(false);
    // Nadie tocó el historial: sigue vacío y se ofrece en el próximo gasto.
    expect(debeOfrecerse(situacion())).toBe(true);
  });

  it("el recorrido entero: no, a los 30 días otra vez, no, y nunca más", () => {
    let h = trasAhoraNo(HISTORIAL_VACIO, AHORA);
    expect(h).toEqual({ noes: 1, ultimoNo: AHORA, aceptada: false });
    expect(debeOfrecerse(situacion({ historial: h, ahora: AHORA + DIA }))).toBe(false);
    const despues = AHORA + 30 * DIA;
    expect(debeOfrecerse(situacion({ historial: h, ahora: despues }))).toBe(true);
    h = trasAhoraNo(h, despues);
    expect(h.noes).toBe(2);
    expect(debeOfrecerse(situacion({ historial: h, ahora: despues + 400 * DIA }))).toBe(false);
  });

  it("después de «Sí, avisame» no vuelve, aunque el teléfono haya quedado apagado", () => {
    const h = trasSi(HISTORIAL_VACIO);
    expect(debeOfrecerse(situacion({ historial: h }))).toBe(false);
  });
});

describe("lo guardado", () => {
  it("lo que no se entiende cuenta como nunca ofrecida", () => {
    expect(leerHistorial(null)).toEqual(HISTORIAL_VACIO);
    expect(leerHistorial("{roto")).toEqual(HISTORIAL_VACIO);
    expect(leerHistorial("null")).toEqual(HISTORIAL_VACIO);
    expect(leerHistorial('{"noes":"dos"}')).toEqual(HISTORIAL_VACIO);
  });

  it("ida y vuelta", () => {
    const h = trasAhoraNo(HISTORIAL_VACIO, AHORA);
    expect(leerHistorial(JSON.stringify(h))).toEqual(h);
  });
});

describe("el texto y la costura con RegistrarV2", () => {
  it("la hoja en voseo, como se pidió", () => {
    expect(INVITACION).toEqual({
      titulo: "¿Te avisamos en el teléfono?",
      texto:
        "Un recordatorio si un día no anotaste nada, y cada gasto que llegue del correo de tu banco, sin monto ni comercio.",
      si: "Sí, avisame",
      no: "Ahora no",
    });
  });

  it("RegistrarV2 emite el evento que escucha la invitación, y solo tras guardar un gasto", () => {
    const fuente = readFileSync("src/app/(mobile)/m/components/v2/registrar-v2.tsx", "utf8");
    expect(fuente).toContain(
      `if (r.tipo === "gasto") window.dispatchEvent(new Event(${JSON.stringify(EVENTO_GASTO_ANOTADO)}));`,
    );
  });
});
