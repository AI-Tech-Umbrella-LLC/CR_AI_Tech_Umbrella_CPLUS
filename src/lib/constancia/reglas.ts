/**
 * Las reglas de la constancia que son DECISIÓN DE PRODUCTO, juntas para cambiarlas en un solo lugar.
 *
 * Hoy la constancia es DIARIA (la alternativa semanal está sin decidir): suma cada día con un
 * registro o con «Hoy no gasté», y los comodines cubren los días sin nada. Ni el lector ni la
 * pantalla repiten estos números; el paso por día vive solo en `motor.ts`.
 */

/** Cuántos días sin registro perdona cada mes calendario. Se usan solos. En 0 no hay comodines. */
export const COMODINES_POR_MES: number = 2;

/**
 * Cuántos meses hacia atrás, además del actual, se leen en cada intento. Casi siempre alcanza el
 * primero; se sigue solo si con lo leído todavía no se sabe dónde empezó la constancia. El último
 * es el tope: una constancia que lo pasa se muestra como «más de un año».
 */
export const MESES_DE_LECTURA = [1, 4, 12] as const;
