import type { Hallazgo, OpcionesRepo, Regla } from "./tipos.d.mts";
export function archivoProhibido(archivo: string): string | null;
export function revisarLineaSecretos(linea: string): Regla[];
export function alcanceSecretos(archivo: string): boolean;
export function revisarRepoSecretos(opciones?: OpcionesRepo): Hallazgo[];
