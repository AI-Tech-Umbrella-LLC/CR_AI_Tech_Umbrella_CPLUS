/** `motivo`: por qué la herramienta no llegó a terminar (no arrancó, la cortó el tiempo). */
export type Corrida = { ok: boolean; salida: string; motivo?: string };
export function archivosCambiados(cwd: string): string[];
export function argumentosDeScript(cwd: string, nombre: string): string[];
export function ejecutar(cmd: string, args: string[], opciones?: { cwd?: string; tope?: number }): Corrida;
export function revisarCierre(
  cambiados: string[],
  correr: (nombre: string, cmd: string, args: string[]) => Corrida,
  cwd?: string,
): { decision: "block"; reason: string } | null;
