import "server-only";

/**
 * EL CANDADO: sin permiso de la persona no sale ningún dato hacia Gemini.
 *
 * Se cierra en un solo lugar, `postJsonWithRetry` de `providers/gemini.ts`, justo antes del único
 * `fetch` a Google: cada envío (y cada reintento) vuelve a leer el permiso, así que retirarlo corta
 * de inmediato. Quien llama no puede olvidarse: el alcance es un parámetro obligatorio de
 * `createGeminiProvider`, de `GeminiProvider` y de `embedTexts`, y sin él no compila.
 *
 * `tests/unit/permiso-ia-candado.test.ts` falla si aparece otra salida hacia Google, un archivo que
 * llama a Gemini fuera del mapa, o un `sinDatosDePersonas` donde sí hay datos de alguien.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { AppError } from "@/lib/errors";
import type { Database } from "@/lib/supabase/database.types";

import { miPermisoIA, permisoIADe } from "./servicio";

/** De quién son los datos que se van a mandar. */
export type AlcanceIA =
  | { readonly tipo: "sesion" }
  | {
      readonly tipo: "dueno";
      readonly userId: string;
      readonly db: SupabaseClient<Database>;
    }
  | { readonly tipo: "sin-personas"; readonly motivo: string };

/** Los datos son de quien tiene la sesión: chat, fotos, sugerencias. */
export const DE_LA_SESION: AlcanceIA = { tipo: "sesion" };

/** Proceso sin sesión (cron, correo, webhook): vale el permiso del dueño de los datos. */
export function delDueno(userId: string, db: SupabaseClient<Database>): AlcanceIA {
  return { tipo: "dueno", userId, db };
}

/** Solo administración: textos propios de la app, sin nada de una persona. No pide permiso. */
export function sinDatosDePersonas(motivo: string): AlcanceIA {
  return { tipo: "sin-personas", motivo };
}

async function permisoDelAlcance(alcance: AlcanceIA) {
  if (alcance.tipo === "sin-personas") return "permitido" as const;
  const permiso =
    alcance.tipo === "sesion" ? await miPermisoIA() : await permisoIADe(alcance.db, alcance.userId);
  return permiso.estado;
}

/** Para saltarse una tarea opcional sin error. La garantía es `exigirPermisoIA`. */
export async function tienePermisoIA(alcance: AlcanceIA): Promise<boolean> {
  return (await permisoDelAlcance(alcance)) === "permitido";
}

/** Lanza `AI_CONSENT` si no se puede mandar. */
export async function exigirPermisoIA(alcance: AlcanceIA): Promise<void> {
  const estado = await permisoDelAlcance(alcance);
  if (estado === "permitido") return;
  throw new AppError(
    "AI_CONSENT",
    estado === "desconocido"
      ? "No pudimos comprobar tu permiso para usar la IA, así que no mandamos nada. Probá de nuevo."
      : undefined,
    { estado },
  );
}
