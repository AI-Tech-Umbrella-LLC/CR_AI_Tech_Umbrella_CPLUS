import "server-only";

import { cache } from "react";

import { readEffectivePlan } from "@/lib/auth/effective-plan";
import { requireUser } from "@/lib/auth/session";
import type { Plan } from "@/lib/plan";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * El plan EFECTIVO (propio o heredado del hogar), o `null` si no se pudo leer. Una sola consulta
 * por pedido, compartida por el layout y la página.
 *
 * No es `getEffectivePlan`: ese cae a `ninguno` ante un fallo, y acá `ninguno` esconde la
 * navegación. Un fallo de lectura no puede dejar sin barra a quien sí paga.
 */
export const leerPlanEfectivo = cache(async (): Promise<Plan | null> => {
  const user = await requireUser();
  try {
    return await readEffectivePlan(await createSupabaseServerClient(), user.id);
  } catch {
    return null;
  }
});
