/**
 * Las constantes de la vitrina de movimiento. Datos sintéticos: no son de nadie ni salen de ningún
 * servicio.
 */
import type { FilaDeMovimiento } from "../../lib/flujo-transacciones-v2";

/** Las cifras entre las que rueda la muestra de «Cambio de una cifra». */
export const CIFRAS_QUE_RUEDAN = ["₡84.500", "₡96.250", "₡71.900"] as const;

/** Los porcentajes por los que pasa la barra de la meta. */
export const PROGRESOS = [35, 60, 85] as const;

/** El alto de cada columna, en porcentaje. */
export const COLUMNAS = [55, 80, 40, 70] as const;

/** Un movimiento de ejemplo para el renglón que se desliza. */
export const FILA_QUE_SE_DESLIZA: FilaDeMovimiento = {
  id: "vitrina-movimiento",
  titulo: "Supermercado",
  detalle: "Comida · tarjeta",
  monto: "−₡12.300",
  entra: false,
  glifo: "carrito",
  sinSobre: false,
  gestionable: true,
  tipo: "gasto",
  sobreId: null,
  valor: -12300,
  busqueda: "supermercado comida tarjeta",
  cifras: "12300",
  edicion: null,
};
