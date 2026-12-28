import "server-only";

/**
 * «Materializar el mes»: lo que abrir Flujo ESCRIBE antes de que nadie lea. Los ingresos recurrentes
 * a los que les toca este mes, las líneas de presupuesto que nacen de deudas, metas, pólizas e
 * inversiones, y la foto del mes que acaba de cerrar.
 *
 * Vivía adentro de `loadBaseView`, y una pantalla que solo necesitaba esto tenía que armar también la
 * vista entera (18 lecturas). `loadBaseView` llama a las mismas piezas, en el orden de siempre.
 */
import { unstable_rethrow } from "next/navigation";

import { isSupabaseConfigured, requireUser } from "@/lib/auth/session";
import { userCurrentPeriod } from "@/lib/time/user-time";
import { esPeriodoAnterior, previousMonthPeriod } from "@/modules/financial-base/engine/period";
import { ensureRecurringIncome } from "@/modules/financial-base/services/budget-service";
import { syncDerivedBudget } from "@/modules/financial-base/services/derived-budget-service";
import { tryGenerateMonthlySnapshot } from "@/modules/financial-base/services/snapshot-service";
import type { Period } from "@/modules/financial-base/types";

export async function exigirSesion(): Promise<void> {
  // La sesión, ANTES que nada: Next renderiza el layout y la página a la vez, así que el redirect
  // del layout de `/m` no frena esta carga. Sin esto, una visita sin sesión lanzaba igual todas las
  // consultas y las tasas de cambio, con la respuesta ya enviada. El modo demo de `/m` (sin sesión
  // a propósito) pasa como siempre: la misma bandera que mira su layout.
  if (process.env.MOBILE_DEMO_PREVIEW !== "1") await requireUser();
}

/** Primera escritura: los ingresos recurrentes. `actual` es el mes en curso de la persona. */
export async function materializarIngresos(period: Period, actual: Period): Promise<void> {
  // Agenda de cobros (puerta 1 de 2 — la otra es el cron de `ventana`): materializa
  // las fuentes recurrentes a las que les toca pago ESTE mes, antes de leer nada.
  // Sin esto el mes recién abierto se lee a medias y de ese presupuesto salen los
  // INDICADORES (score de salud, DTI, contexto del asesor), no sólo el titular.
  //
  // Sólo el mes EN CURSO: navegar a un mes viejo no debe crear filas hacia atrás.
  // Best-effort e idempotente; si falla, la vista se arma igual con lo que haya. Un redirect o un
  // notFound no son una falla: son señales de Next y siguen de largo.
  if (period.year === actual.year && period.month === actual.month) {
    await ensureRecurringIncome(period).catch((err: unknown) => unstable_rethrow(err));
  }
}

/** Segunda escritura: las líneas derivadas. */
export async function materializarDerivadas(period: Period, actual: Period): Promise<void> {
  // Plan derivado (Fase 3): sincroniza las líneas que nacen de entidades
  // ANTES de leer el presupuesto, para que el periodo refleje deudas/metas/
  // pólizas/recurrentes/dividendos al día. Best-effort: si falla, la vista
  // carga igual con lo que haya.
  // El guard va en ESTE caller y no dentro de syncDerivedBudget: una LECTURA no debe
  // escribir, pero rental-service y dividend-service sí la llaman a propósito con el mes
  // del pago —que puede ser pasado— y necesitan el id de la línea que materializa.
  // Mismo criterio que `materializarIngresos`; acá el mes en curso Y los futuros
  // sí sincronizan, porque un presupuesto por venir todavía se puede planificar.
  try {
    if (!esPeriodoAnterior(period, actual)) await syncDerivedBudget(period);
  } catch (err) {
    // Las señales de control de Next (redirect, notFound) no son un error del sync.
    unstable_rethrow(err);
    // Best-effort: la vista carga igual. Pero logueamos (antes el catch vacío
    // escondió un fallo del sync durante horas).
    console.error("[loadBaseView] syncDerivedBudget falló:", err);
  }
}

/**
 * Materializa el mes en curso para una pantalla que lee lo suyo por su cuenta (Flujo · Resumen y
 * Recurrentes en `/m` v2). `false` sin Supabase configurado, como el `null` de `loadBaseView`.
 *
 * La foto del mes anterior se dispara acá, ya terminadas las dos escrituras, porque una de ellas
 * barre líneas huérfanas de cualquier mes. Hace sus propias lecturas de ese mes, así que una lectura
 * de la pantalla que falle no la frena ni le cambia lo que guarda.
 */
export async function materializarMes(): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  await exigirSesion();
  const actual = await userCurrentPeriod();
  await materializarIngresos(actual, actual);
  await materializarDerivadas(actual, actual);
  void tryGenerateMonthlySnapshot(previousMonthPeriod(actual));
  return true;
}
