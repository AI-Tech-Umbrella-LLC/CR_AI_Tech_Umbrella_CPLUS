/**
 * ¿Un frasco de ahorro es un FONDO o una META? En Planes van en vistas distintas, y ninguno puede
 * salir en las dos. Es un fondo si es de defensa (emergencia o paz) o si se reinicia por período
 * (marchamo, mantenimiento: plata que se junta para usarla y volver a empezar). Lo demás es una
 * meta: se junta una vez, para algo.
 */
import { isDefenseFundGoalType } from "@/modules/wealth/engine/fund-sizing";

export function esUnFondo(frasco: {
  goalType?: string | null;
  recurrence?: string | null;
}): boolean {
  return (
    isDefenseFundGoalType(frasco.goalType) ||
    (frasco.recurrence != null && frasco.recurrence !== "ninguna")
  );
}
