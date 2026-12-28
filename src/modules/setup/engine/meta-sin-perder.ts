import type { SetupGoal } from "@/modules/setup/types";

/**
 * Lo que una meta o un fondo ya tiene y el asistente no edita, para mandarlo al guardar.
 *
 * `editGoalAction` reescribe la fila entera: lo que no viaja, se borra. Guardar solo el aporte dejaba
 * la fecha, la prioridad, el lugar de la plata, la póliza y la marca de esencial en blanco.
 */
export function loQueNoSeEdita(meta: SetupGoal) {
  return {
    targetDate: meta.targetDate ?? undefined,
    priority: meta.priority ?? undefined,
    storedIn: meta.storedIn,
    policyId: meta.policyId,
    isEssential: meta.isEssential,
  };
}
