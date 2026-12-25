export type Corrida = { ok: boolean; salida: string };
export function archivosCambiados(cwd: string): string[];
export function revisarCierre(
  cambiados: string[],
  correr: (nombre: string, cmd: string, args: string[]) => Corrida,
): { decision: "block"; reason: string } | null;
