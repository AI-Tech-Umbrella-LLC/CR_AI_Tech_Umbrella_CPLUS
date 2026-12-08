/**
 * Asesor de `/m` v2 — lo que la pantalla escribe antes de que la persona pregunte nada: el saludo
 * y las sugerencias. Puro.
 *
 * La pantalla es la del mockup `Asesor.dc.html`. El saludo del mockup dice cómo va el mes y
 * cuánto queda libre («Buenas, Ana. Hoy vas ₡38.000 por debajo del ritmo ideal y te quedan
 * ₡505.000 libres para lo que falta de diciembre.»): son la frase del ritmo y el «libre para
 * gastar» de Hoy, no un cálculo nuevo. Las respuestas las escribe el asesor de siempre.
 */

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "setiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

export type AsesorV2 = {
  saludo: string;
  /** Las preguntas que se ofrecen con un toque. */
  sugerencias: string[];
};

export function asesorV2(
  entrada: {
    hoyISO: string;
    /** El nombre de pila; `null` si la persona no dio ninguno. */
    nombre: string | null;
    /**
     * Cómo va el mes: la frase del ritmo de Hoy y lo libre para gastar. `null` si no se pudo leer
     * o si el mes todavía no tiene presupuesto (no hay ritmo ni libre que decir).
     */
    ritmo: { frase: string; libre: number } | null;
  },
  fmt: (n: number) => string,
): AsesorV2 {
  const e = entrada;
  const mes = MESES[Number(e.hoyISO.slice(5, 7)) - 1] ?? "este mes";
  const buenas = e.nombre ? `Buenas, ${e.nombre}.` : "Buenas.";

  let cuerpo = "Preguntame lo que quieras sobre tu plata.";
  if (e.ritmo) {
    const frase = e.ritmo.frase.trim();
    const libre = Math.round(e.ritmo.libre);
    // «Vas ₡38.000 por debajo del ritmo ideal.» se vuelve «Hoy vas …», y lo libre va en la misma
    // oración, como en el mockup. Cualquier otra frase (mes recién abierto, ya no queda libre) se
    // dice tal cual, y lo libre —si queda— va aparte.
    if (/^Vas /.test(frase)) {
      const comoVas = `Hoy v${frase.slice(1).replace(/\.$/, "")}`;
      cuerpo =
        libre > 0
          ? `${comoVas} y te quedan ${fmt(libre)} libres para lo que falta de ${mes}.`
          : `${comoVas}.`;
    } else
      cuerpo =
        libre > 0 ? `${frase} Te quedan ${fmt(libre)} libres para lo que falta de ${mes}.` : frase;
  }

  return {
    saludo: `${buenas} ${cuerpo}`,
    sugerencias: [`¿Cómo cierro ${mes}?`, "¿Adelanto una deuda?", "Resumí mi semana"],
  };
}
