/**
 * La cifra que rueda (`lib/rueda-v2`). Lo que hay que demostrar: que solo rueda lo que es una
 * cifra, que cada cuadro es un número redondo entre la cifra anterior y la nueva, y que al
 * terminar queda EXACTAMENTE la cifra nueva.
 */
import { describe, it, expect } from "vitest";

import {
  DURACION_DE_LA_RUEDA,
  cuadroDeLaRueda,
  escribirCifra,
  leerCifra,
  pasoDeLaRueda,
  ruedaEntre,
} from "../../src/app/(mobile)/m/lib/rueda-v2";

describe("leer una cifra", () => {
  it("un importe: el símbolo, el valor y con qué se separan los miles", () => {
    expect(leerCifra("₡505.000")).toEqual({ antes: "₡", valor: 505000, despues: "", miles: "." });
    expect(leerCifra("$1,250")).toEqual({ antes: "$", valor: 1250, despues: "", miles: "," });
    expect(leerCifra("−₡46.000")).toEqual({ antes: "−₡", valor: 46000, despues: "", miles: "." });
    expect(leerCifra("₡1.887.650.000")?.valor).toBe(1887650000);
    // Los miles separados con espacio fino, como los escribe `Intl` en algunos idiomas.
    expect(leerCifra("1 250 €")).toEqual({
      antes: "",
      valor: 1250,
      despues: " €",
      miles: " ",
    });
  });

  it("una cifra chica no lleva separador, y un porcentaje entero también es una cifra", () => {
    expect(leerCifra("₡950")).toEqual({ antes: "₡", valor: 950, despues: "", miles: "" });
    expect(leerCifra("65 %")).toEqual({ antes: "", valor: 65, despues: " %", miles: "" });
    expect(leerCifra("0")).toEqual({ antes: "", valor: 0, despues: "", miles: "" });
  });

  it("lo que no es un entero con sus separadores no es una cifra que ruede", () => {
    for (const texto of ["5,2", "3,9 meses", "5,2 %", "Jun 2028", "3 de 5", "—", "", "₡", "12.5"])
      expect(leerCifra(texto), texto).toBeNull();
    // Dos separadores distintos en el mismo número: no es un entero agrupado.
    expect(leerCifra("1.250,500")).toBeNull();
    // Ni un número que ya no se puede contar con exactitud.
    expect(leerCifra("₡99999999999999999999")).toBeNull();
  });
});

describe("escribir una cifra", () => {
  it("con la forma de la que se leyó: su símbolo, sus separadores y su cola", () => {
    const forma = leerCifra("₡505.000")!;
    expect(escribirCifra(forma, 467000)).toBe("₡467.000");
    expect(escribirCifra(forma, 1234567)).toBe("₡1.234.567");
    expect(escribirCifra(forma, 950)).toBe("₡950");
    expect(escribirCifra(leerCifra("65 %")!, 70)).toBe("70 %");
    expect(escribirCifra(leerCifra("$1,250")!, 99999)).toBe("$99,999");
    // Una cifra que se leyó sin separador se escribe sin separador: no se le inventa uno.
    expect(escribirCifra(leerCifra("65 %")!, 1200)).toBe("1200 %");
    // El signo va en el símbolo: el número se escribe sin él, y sin decimales.
    expect(escribirCifra(forma, -1200.4)).toBe("₡1.200");
  });
});

describe("de a cuánto salta", () => {
  it("medio millar en las cifras de seis dígitos, como el mockup", () => {
    expect(pasoDeLaRueda(505000, 467000)).toBe(500);
    expect(pasoDeLaRueda(505000, 212000)).toBe(500);
    // Manda la mayor de las dos, vaya hacia donde vaya: de ₡505.000 a ₡900 también es de a ₡500.
    expect(pasoDeLaRueda(505000, 900)).toBe(500);
    expect(pasoDeLaRueda(900, 505000)).toBe(500);
  });

  it("en proporción para las demás, y de a uno las chicas", () => {
    expect(pasoDeLaRueda(1250, 1900)).toBe(5);
    expect(pasoDeLaRueda(48000, 12000)).toBe(50);
    expect(pasoDeLaRueda(19145000, 17000000)).toBe(50000);
    expect(pasoDeLaRueda(60, 65)).toBe(1);
    expect(pasoDeLaRueda(999, 0)).toBe(1);
  });

  it("si lo que cambia es poco frente a la cifra, manda el cambio: si no, no se vería rodar", () => {
    // ₡38.500 sobre ₡665 millones: con el paso de la cifra (₡500.000) saltaría de una vez.
    expect(pasoDeLaRueda(665000000, 664961500)).toBe(500);
    expect(pasoDeLaRueda(505000, 504200)).toBe(10);
    expect(pasoDeLaRueda(505000, 504999)).toBe(10);
  });

  it("no depende del signo ni del sentido", () => {
    expect(pasoDeLaRueda(467000, 505000)).toBe(pasoDeLaRueda(505000, 467000));
    expect(pasoDeLaRueda(-505000, -467000)).toBe(500);
  });
});

describe("cada cuadro", () => {
  it("arranca en la cifra anterior y termina EXACTAMENTE en la nueva, aunque no sea redonda", () => {
    expect(cuadroDeLaRueda(505000, 466730, 0)).toBe(505000);
    expect(cuadroDeLaRueda(505000, 466730, 1)).toBe(466730);
    expect(cuadroDeLaRueda(505000, 466730, 1.4)).toBe(466730);
    expect(cuadroDeLaRueda(505000, 466730, -0.2)).toBe(505000);
  });

  it("en el camino va en pasos redondos, sin pasarse ni volver atrás", () => {
    let previo = 505000;
    for (let p = 0.02; p < 1; p += 0.02) {
      const cuadro = cuadroDeLaRueda(505000, 467000, p);
      expect(cuadro % 500, `p=${p}`).toBe(0);
      expect(cuadro).toBeLessThanOrEqual(previo);
      expect(cuadro).toBeGreaterThanOrEqual(467000);
      previo = cuadro;
    }
    // Y hacia arriba igual.
    previo = 467000;
    for (let p = 0.02; p < 1; p += 0.02) {
      const cuadro = cuadroDeLaRueda(467000, 505000, p);
      expect(cuadro).toBeGreaterThanOrEqual(previo);
      expect(cuadro).toBeLessThanOrEqual(505000);
      previo = cuadro;
    }
  });

  it("arranca rápido y frena al final: a mitad de tiempo ya recorrió casi todo", () => {
    // Cúbica de salida: 1 − (1 − 0,5)³ = 0,875 del camino.
    expect(cuadroDeLaRueda(0, 800000, 0.5)).toBe(700000);
    expect(cuadroDeLaRueda(800000, 0, 0.5)).toBe(100000);
  });

  it("dura lo del mockup", () => {
    expect(DURACION_DE_LA_RUEDA).toBe(600);
  });
});

describe("si se rueda de un texto a otro", () => {
  it("entre dos cifras con el mismo símbolo", () => {
    expect(ruedaEntre("₡505.000", "₡467.000")).toMatchObject({ desde: 505000, hasta: 467000 });
    expect(ruedaEntre("60 %", "65 %")).toMatchObject({ desde: 60, hasta: 65 });
  });

  it("no, si es la misma, si cambió el signo o el símbolo, o si alguna no es una cifra", () => {
    expect(ruedaEntre("₡505.000", "₡505.000")).toBeNull();
    expect(ruedaEntre("₡38.000", "−₡12.000")).toBeNull();
    expect(ruedaEntre("₡38.000", "$38")).toBeNull();
    expect(ruedaEntre("60 %", "65")).toBeNull();
    expect(ruedaEntre("Jun 2028", "Dic 2027")).toBeNull();
    expect(ruedaEntre("—", "₡505.000")).toBeNull();
    expect(ruedaEntre("₡505.000", "5,2")).toBeNull();
  });

  it("al bajar de miles a cientos, los cuadros del camino conservan el separador", () => {
    const rueda = ruedaEntre("₡12.400", "₡950")!;
    expect(rueda.forma.miles).toBe(".");
    expect(escribirCifra(rueda.forma, cuadroDeLaRueda(rueda.desde, rueda.hasta, 0.1))).toMatch(
      /^₡\d{1,2}\.\d{3}$/,
    );
    expect(escribirCifra(rueda.forma, rueda.hasta)).toBe("₡950");
  });
});
