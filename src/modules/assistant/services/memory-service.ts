import "server-only";

/**
 * Lectura de lo que el asesor recuerda, para pintar la pantalla de la cuenta.
 *
 * Vive aparte de `api/actions` porque ese archivo importa los barrels de Control y Patrimonio, y
 * una página que lo toca se lleva los componentes y gráficos de los dos en su JS de arranque.
 */
import type { MemoryCategory } from "@/lib/ai/memory-facts";
import { isSupabaseConfigured } from "@/lib/auth/session";

/** Un recuerdo tal como lo ve la pantalla de Ajustes. */
export type MemoryItem = {
  id: string;
  fact: string;
  category: MemoryCategory;
  status: "activa" | "archivada";
  updatedAt: string;
};

/** Lo que el asesor recuerda del usuario: activos primero, archivados después. */
export async function listMyMemory(): Promise<MemoryItem[]> {
  if (!isSupabaseConfigured()) return [];
  const { listMemoryForUser } = await import("@/lib/ai/memory-store");
  const facts = await listMemoryForUser();
  return facts.map((f) => ({
    id: f.id,
    fact: f.fact,
    category: f.category,
    status: f.status,
    updatedAt: f.updatedAt,
  }));
}
