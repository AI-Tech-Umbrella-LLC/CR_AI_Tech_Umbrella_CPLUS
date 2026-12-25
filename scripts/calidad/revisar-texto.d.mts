import type { Hallazgo, OpcionesRepo, Regla } from "./tipos.d.mts";
export function alcanceTexto(archivo: string): boolean;
export function extraerTextos(codigo: string, archivo?: string): { linea: number; lineaFin: number; texto: string }[];
export function revisarTexto(texto: string): Regla[];
export function revisarArchivoTexto(archivo: string, codigo: string, lineas?: Set<number> | null): Hallazgo[];
export function revisarRepoTexto(opciones?: OpcionesRepo): Hallazgo[];
