/**
 * El candado de la IA, abierto: para las pruebas de OTRA cosa (ruteo, presupuesto, moneda) en las que
 * la persona ya dio el permiso. El candado de verdad se prueba en `permiso-ia-candado.test.ts`.
 *
 *   vi.mock("@/lib/ai/permiso/candado", () => import("../stubs/permiso-concedido"));
 */
export const DE_LA_SESION = { tipo: "sesion" } as const;
export const delDueno = (userId: string) => ({ tipo: "dueno", userId }) as const;
export const sinDatosDePersonas = (motivo: string) => ({ tipo: "sin-personas", motivo }) as const;
export const tienePermisoIA = async (): Promise<boolean> => true;
export const exigirPermisoIA = async (): Promise<void> => {};
