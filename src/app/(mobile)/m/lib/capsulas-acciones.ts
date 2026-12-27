"use server";

/**
 * Lo que la persona hizo con una cápsula: quedó a la vista, la abrió o la descartó. Solo se anota el
 * nombre de la cápsula, nunca su número. Best-effort y sin esperar: si no se registra, no pasa nada.
 *
 * Con la bandera apagada no hace nada: la acción existe en el servidor aunque nadie la llame.
 */
import { esCapsula, type CapsulaId } from "@/lib/capsulas/catalogo";
import { capsulasEnabled } from "@/lib/flags";

export async function anotarCapsula(
  capsula: CapsulaId,
  que: "vista" | "abrir" | "descartar",
): Promise<void> {
  // Llega del navegador: se comprueba contra el catálogo antes de escribir nada.
  if (!capsulasEnabled() || !esCapsula(capsula)) return;
  if (que !== "vista" && que !== "abrir" && que !== "descartar") return;
  const { programarEventoDeSesion } = await import("@/lib/product-events");
  programarEventoDeSesion(
    que === "vista"
      ? { kind: "capsula_vista", capsula }
      : { kind: "capsula_respondida", capsula, respuesta: que },
  );
}
