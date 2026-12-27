/**
 * Lo que se le dice a la persona sobre su archivo. Lo comparten la hoja de /m y la ventana de la
 * web: mismas cuentas, mismas palabras.
 */
import type { Comparacion, RazonSinMarcar } from "@/modules/financial-base/engine/comparar-archivo";

const uno = (n: number, singular: string, plural: string) => (n === 1 ? singular : plural);

/** «Tenés 138 de 142 movimientos.» en partes, para dibujar grande la cifra. */
export function titulo(c: Comparacion) {
  return {
    antes: "Tenés",
    cifra: `${c.registradas} de ${c.total}`,
    // Con filas sin entender el total no es el del archivo, y se dice.
    despues:
      uno(c.total, "movimiento", "movimientos") + (c.sinEntender > 0 ? " que pudimos leer." : "."),
  };
}

export function frase(c: Comparacion): string {
  if (c.completa) return "Ya está todo.";
  const n = c.faltantes.length;
  if (n > 0) return `${uno(n, "Falta", "Faltan")} ${n}.`;
  if (c.registradas === c.total) return "De esos, no falta ninguno.";
  const m = c.porDecidir.length;
  return m > 0 ? `${uno(m, "Queda", "Quedan")} ${m} por decidir.` : "No falta agregar ninguno.";
}

export const sinEntender = (n: number) =>
  `${n} ${uno(n, "fila del archivo no se entendió", "filas del archivo no se entendieron")}. ${uno(n, "Revisala", "Revisalas")} en el estado de cuenta.`;

export const esperando = (n: number) =>
  `${n} ya ${uno(n, "llegó y espera", "llegaron y esperan")} en «Pagos por guardar».`;

export const fueraDelArchivo = (n: number) =>
  `Hay ${n} que no ${uno(n, "está", "están")} en este archivo: ${uno(n, "puede", "pueden")} ser efectivo o de otra cuenta.`;

export const puedeSer = (comercio: string) =>
  `Puede ser este: ${comercio}, que llegó sin el monto.`;

export const seRepite = (veces: number) => `Aparece ${veces} veces en el archivo.`;

export const RAZON: Record<RazonSinMarcar, string> = {
  pago_de_tarjeta: "Parece el pago de una tarjeta. Si ya anotás las compras, contaría dos veces.",
  traslado: "Parece un traslado entre tus cuentas.",
  devolucion: "Parece una devolución o un cargo anulado.",
  tiene_devolucion: "El archivo trae una devolución por el mismo monto.",
  traslado_registrado: "Ya tenés un traslado por este monto en esos días.",
};

export const agregar = (n: number) =>
  n === 0 ? "Marcá los que querés agregar" : `Agregar ${n} ${uno(n, "movimiento", "movimientos")}`;

export const noSeAgregaron = (n: number) =>
  `No pudimos agregar ${n} ${uno(n, "movimiento", "movimientos")}. Probá de nuevo.`;

export const AYUDA_COMPARACION =
  "Buscamos cada fila entre tus movimientos por moneda, monto y fecha, con hasta 3 días de diferencia. Comparar no guarda nada. Lo que agregás queda sin sobre y por revisar, en Transacciones.";

export const AYUDA_COLUMNAS =
  "Los nombres de las columnas, con la fecha y el monto. El monto puede venir en una sola columna o en dos, como débito y crédito. Si están, también leemos la descripción, el tipo y la moneda. No importa si arriba trae tu nombre o el número de cuenta.";

export const PREGUNTA = "¿Qué son los montos de este archivo?";
export const OPCIONES = [
  { valor: "gasto", texto: "Compras y gastos" },
  { valor: "ingreso", texto: "Dinero que entró" },
] as const;
export const POR_QUE_PREGUNTAMOS =
  "El archivo trae todos los montos en positivo y no dice si el dinero salió o entró.";
export const PARECE_DE_TARJETA = "El archivo dice que es de una tarjeta de crédito.";

export const AYUDA_MONEDA = "La moneda que elegís se usa solo en las filas que no traen la suya.";

export const SIN_MOVIMIENTOS =
  "No encontramos movimientos en el archivo. Revisá que traiga los nombres de las columnas, con la fecha y el monto.";
export const NO_ES_CSV = "No pudimos leer el archivo. Descargalo del banco en formato CSV.";
export const SIN_CONEXION = "No pudimos conectarnos. Revisá la conexión y probá de nuevo.";
