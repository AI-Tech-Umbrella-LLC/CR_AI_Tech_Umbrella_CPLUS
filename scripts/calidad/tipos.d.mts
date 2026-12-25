/** Tipos compartidos de los controles de calidad (scripts/calidad). */
export type Nivel = "BLOQUEA" | "AVISO";
export type Regla = { nivel: Nivel; regla: string; detalle: string };
export type Hallazgo = Regla & { archivo: string; linea: number };
export type OpcionesRepo = { cwd?: string; base?: string | null; trabajo?: boolean; todo?: boolean; rutas?: string[] };
