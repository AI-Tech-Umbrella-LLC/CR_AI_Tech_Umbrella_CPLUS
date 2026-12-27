/**
 * La fila del aviso de gastos, igual en la web y en `/m`. Sin servidor: la leen los componentes. Se
 * muestra solo con la bandera de push prendida y el canal push encendido.
 */
export const FILA_DE_GASTOS = {
  key: "gastoNuevo",
  label: "Gastos de tu banco",
  hint: "Te avisamos en el teléfono cuando el correo de tu banco trae uno.",
  ayuda:
    "Te decimos si ya quedó en su sobre o si falta elegirlo, sin monto ni comercio. De noche, en iPhone llega sin sonido. Si en la mañana falta el sobre y no abriste la app, te lo recordamos una vez.",
} as const;
