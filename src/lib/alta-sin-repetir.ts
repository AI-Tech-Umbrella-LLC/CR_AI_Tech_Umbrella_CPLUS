/**
 * Mandar un formulario que registra plata, con la guarda de repetidos del servidor.
 *
 * Si el servidor dice que eso ya parece estar (`repetido`), el formulario muestra su mensaje («Si es
 * otro, guardá de nuevo») como cualquier error. Cuando la persona vuelve a guardar EXACTAMENTE lo
 * mismo, esa es su respuesta y va con el permiso. Si cambia algo, se vuelve a revisar.
 *
 * Vive fuera de React para que sirva igual en los formularios de la web, los de la app y los que
 * envuelve `FormShell`. Un formulario puede pasar dos veces por acá (el propio y el de `FormShell`):
 * cada paso recuerda lo suyo, así que el permiso llega aunque el de adentro rearme la carga.
 */
const VIGENCIA_MS = 5 * 60 * 1000;
/** Lo que ya se preguntó, y hasta cuándo vale volver a guardar como respuesta. */
const preguntado = new Map<string, number>();

export async function sinRepetir<T, R extends { ok: boolean }>(
  accion: (carga: T) => Promise<R>,
  carga: T,
): Promise<R> {
  const huella = JSON.stringify(carga);
  const yaPreguntado = Date.now() < (preguntado.get(huella) ?? 0);
  const res = await accion(yaPreguntado ? { ...carga, allowDuplicate: true } : carga);
  if (res.ok) preguntado.delete(huella);
  else if ((res as { repetido?: true }).repetido) preguntado.set(huella, Date.now() + VIGENCIA_MS);
  return res;
}
