/**
 * LO ÚNICO QUE PUEDE DECIR UN AVISO DE GASTOS. Textos cerrados: ni monto, ni comercio, ni sobre, ni
 * nada de la persona. Se lee con el teléfono bloqueado y pasa por Apple o Google (guía 4.5.4 de
 * Apple); el detalle se ve adentro.
 *
 * La garantía es doble: el tipo solo admite estas frases (`MensajePush` lo exige para
 * «gasto_detectado») y las funciones reciben cuántos son y cómo quedaron, nunca el gasto.
 */
type Cuando = "" | " de ayer" | " de hoy" | " de ayer y hoy";

export type TextoDeGasto = {
  titulo:
    | `Tenés un gasto nuevo${Cuando}`
    | `Tenés ${number} gastos nuevos${Cuando}`
    | "Tu pago ya tiene su monto";
  cuerpo:
    | "¿A qué sobre va?"
    | "Quedó en su sobre"
    | "Cada uno quedó en su sobre"
    | "Falta elegir el sobre de cada uno"
    | "A 1 le falta el sobre"
    | `A ${number} les falta el sobre`;
};

export function textoDeUno(g: { guardado: boolean; completoPago: boolean }): TextoDeGasto {
  return {
    // De un pago de Apple Pay la persona ya sabía: lo nuevo es que llegó su monto.
    titulo: g.completoPago ? "Tu pago ya tiene su monto" : "Tenés un gasto nuevo",
    cuerpo: g.guardado ? "Quedó en su sobre" : "¿A qué sobre va?",
  };
}

/** Un solo aviso para una tanda: cuántos son y cuántos esperan. */
export function textoDeVarios(cuantos: number, faltan: number): TextoDeGasto {
  return {
    titulo: `Tenés ${cuantos} gastos nuevos`,
    cuerpo:
      faltan === 0
        ? "Cada uno quedó en su sobre"
        : faltan === cuantos
          ? "Falta elegir el sobre de cada uno"
          : faltan === 1
            ? "A 1 le falta el sobre"
            : `A ${faltan} les falta el sobre`,
  };
}

/**
 * El recordatorio de la mañana. `fechas` son los días de cada gasto, los mismos que se ven adentro:
 * uno de las 2:00 es de hoy, no de ayer. Si alguno no es de ninguno de los dos, no se dice cuándo.
 */
export function textoDeLaManana(
  fechas: readonly string[],
  dias: { ayer: string; hoy: string },
): TextoDeGasto {
  const deAyer = fechas.filter((f) => f === dias.ayer).length;
  const deHoy = fechas.filter((f) => f === dias.hoy).length;
  const cuando: Cuando =
    deAyer + deHoy < fechas.length
      ? ""
      : deHoy === 0
        ? " de ayer"
        : deAyer === 0
          ? " de hoy"
          : " de ayer y hoy";
  return fechas.length === 1
    ? { titulo: `Tenés un gasto nuevo${cuando}`, cuerpo: "¿A qué sobre va?" }
    : {
        titulo: `Tenés ${fechas.length} gastos nuevos${cuando}`,
        cuerpo: "Falta elegir el sobre de cada uno",
      };
}
