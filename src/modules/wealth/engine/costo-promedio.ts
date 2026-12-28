/**
 * El costo promedio REAL de una posición. Puro.
 *
 * `investment_holdings.average_cost` guarda dos decimales: una cripto comprada a 0,0462 queda en 0,05
 * y cantidad × promedio decía $10.000 donde se pagaron $9.240. `cost_basis` guarda lo pagado al
 * centavo, así que el promedio se recupera como pagado ÷ cantidad.
 *
 * Solo cuando la diferencia entre los dos es la que deja ese redondeo (hasta medio centavo por
 * unidad). Si es menor que un centavo, el promedio guardado ya está bien y no se toca. Si es mayor,
 * las columnas dicen cosas distintas (dato viejo, posición por completar) y se respeta el promedio.
 */
const MEDIO_CENTAVO = 0.005;

export function costoPromedioReal(
  cantidad: number,
  promedioGuardado: number,
  pagado: number | null | undefined,
): number {
  // En 0 nadie anotó lo pagado (es el valor por defecto de la columna): nunca «$0 invertido».
  if (!(pagado != null && pagado > 0) || !(cantidad > 0)) return promedioGuardado;
  const diferencia = Math.abs(pagado - cantidad * promedioGuardado);
  const holgura = MEDIO_CENTAVO * 1.01; // el propio redondeo de `pagado`, con aire de coma flotante
  if (diferencia <= holgura || diferencia > cantidad * MEDIO_CENTAVO + holgura) {
    return promedioGuardado;
  }
  return pagado / cantidad;
}
