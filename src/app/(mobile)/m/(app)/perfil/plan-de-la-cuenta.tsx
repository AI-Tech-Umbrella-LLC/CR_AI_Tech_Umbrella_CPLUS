import { HelpTip } from "@/components/shared/help-tip";
import { getUser, isSupabaseConfigured } from "@/lib/auth/session";
import { origenDeSuscripcion, type OrigenSuscripcion } from "@/lib/billing/subscription-source";
import { lineaDeRenovacion } from "@/lib/billing/subscription-detail-rules";
import { PLAN_LABEL } from "@/lib/plan";
import { ayudaDelUso, fraccionUsada, porcentajeUsado } from "@/lib/planes/uso-del-mes";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { textoPlanHeredado, type AccountInfo } from "@/modules/account/services/account-service";
import type { DetalleSuscripcion } from "@/modules/account/services/subscription-detail";

import { MDataRow, MProgress } from "../../components/content-kit";

/**
 * Lo del plan que comparten la pantalla de siempre (`?administrar=1`) y la sección «Plan y hogar»
 * de Cuenta (M6 · paso 16 · PR 5): por dónde paga y la fila del plan con su uso del mes.
 */

/**
 * ¿Por dónde paga? Decide si se ofrece gestionar o restaurar en la tienda (solo en la app nativa).
 * Best-effort: si la consulta falla, se ofrecen las filas de tienda.
 */
export async function origenDelPago(): Promise<{
  origen: OrigenSuscripcion;
  plataformaTienda: "ios" | "android" | null;
}> {
  let origen: OrigenSuscripcion = "ninguna";
  let plataformaTienda: "ios" | "android" | null = null;
  if (!isSupabaseConfigured()) return { origen, plataformaTienda };
  try {
    const user = await getUser();
    if (user) {
      const supabase = await createSupabaseServerClient();
      const { data } = await supabase
        .from("profiles")
        .select("plan, stripe_subscription_id, store_subscription_active, store_platform")
        .eq("id", user.id)
        .maybeSingle();
      if (data) {
        origen = origenDeSuscripcion(data);
        plataformaTienda = (data.store_platform as "ios" | "android" | null) ?? null;
      }
    }
  } catch {
    origen = "ninguna";
  }
  return { origen, plataformaTienda };
}

/**
 * La fila del plan: el plan con el que usa la app (el propio o el heredado del hogar), cuándo se
 * renueva y cuánto de My Agent C+ usó este mes.
 */
export function FilaDelPlan({
  acc,
  detalle,
}: {
  acc: AccountInfo;
  /** El período y la renovación de la suscripción propia (null si hereda, no paga o falla). */
  detalle: DetalleSuscripcion | null;
}) {
  const renovacion = detalle ? lineaDeRenovacion(detalle) : null;
  const ayudaUso = ayudaDelUso(acc.planEfectivo);
  const usoDelMes = (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      Uso de My Agent C+ este mes
      {ayudaUso ? <HelpTip text={ayudaUso} label="Cuánto incluye tu plan" /> : null}
    </span>
  );

  return (
    <MDataRow
      title={
        acc.heredadoDe ? (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            Plan {PLAN_LABEL[acc.planEfectivo]}
            <HelpTip text={textoPlanHeredado(acc.heredadoDe)} label="De dónde viene tu plan" />
          </span>
        ) : (
          `Plan ${PLAN_LABEL[acc.planEfectivo]}${detalle ? ` · ${detalle.periodo}` : ""}`
        )
      }
      subtitle={
        renovacion ? (
          <>
            {/* `.m-ds` es de un renglón: acá baja, para que la fecha se vea entera. */}
            <span style={{ display: "block", whiteSpace: "normal" }}>{renovacion}</span>
            {usoDelMes}
          </>
        ) : (
          usoDelMes
        )
      }
      value={porcentajeUsado(acc.tokensUsed, acc.tokenLimit)}
      slot={
        <MProgress
          value={fraccionUsada(acc.tokensUsed, acc.tokenLimit)}
          tone="success"
          height={8}
        />
      }
    />
  );
}
