/**
 * ¿El primer mes con ingresos está incompleto porque la persona empezó a usar la app a mitad de ese
 * mes? Lo usa la estabilidad del ingreso: medio mes de datos no es un mes en que se ganó la mitad.
 *
 * El inicio es el alta de la cuenta (`profiles.created_at`), en la zona de la persona. No alcanza con
 * la fecha del primer ingreso: un salario que entra el 15 también es de alguien que empezó el 1.
 *
 * Dice que sí solo cuando se sabe. Con ingresos de antes de ese mes (los cargó después), o con los de
 * otra persona del hogar en ese mes (su alta no se puede leer), dice que no. Si algo falla, también.
 */
import "server-only";
import { resolveAuth, type AuthContext } from "@/lib/auth/auth-context";
import { householdMemberIds } from "@/lib/household/active";
import { knownUserTz, ymdInTz } from "@/lib/time/user-time";
import { monthPeriod } from "@/modules/financial-base/engine/period";

export async function empezoAMitadDe(
  /** `YYYY-MM`. */
  mes: string,
  ctx?: AuthContext,
): Promise<boolean> {
  try {
    const { db, userId } = await resolveAuth(ctx);
    const [{ data: perfil }, tz] = await Promise.all([
      db.from("profiles").select("created_at").eq("id", userId).maybeSingle(),
      knownUserTz(ctx),
    ]);
    // Sin su zona, el alta del 1 a la noche se leería como del 2.
    if (!perfil?.created_at || !tz) return false;
    const alta = ymdInTz(tz, new Date(perfil.created_at));
    const { year, month, from, to } = monthPeriod(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)));
    if (alta.year !== year || alta.month !== month || alta.day <= 1) return false;

    const hogar = await householdMemberIds(db, userId);
    const otros = hogar.filter((id) => id !== userId);
    // Sin el capital que vuelve (inversiones y metas), igual que la historia del ingreso.
    const ingresosDe = (ids: string[]) =>
      db
        .from("transactions")
        .select("id")
        .eq("kind", "ingreso")
        .not("linked_kind", "in", "(goal,holding)")
        .in("user_id", ids);
    const [antes, deOtros] = await Promise.all([
      ingresosDe(hogar).lt("occurred_on", from).limit(1),
      otros.length > 0
        ? ingresosDe(otros).gte("occurred_on", from).lte("occurred_on", to).limit(1)
        : { data: [] },
    ]);
    return antes.data?.length === 0 && deOtros.data?.length === 0;
  } catch {
    return false;
  }
}
