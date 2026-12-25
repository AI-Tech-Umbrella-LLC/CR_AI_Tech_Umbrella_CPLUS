import type { Hallazgo, OpcionesRepo, Regla } from "./tipos.d.mts";
export function alcanceTokens(archivo: string): boolean;
export function esV2(archivo: string): boolean;
export function revisarLineaTokens(linea: string, archivo: string): Regla[];
export function revisarRepoTokens(opciones?: OpcionesRepo): Hallazgo[];
