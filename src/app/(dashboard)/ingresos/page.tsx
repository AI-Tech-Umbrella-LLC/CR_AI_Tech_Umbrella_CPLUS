import { Suspense } from "react";
import { loadBaseView } from "@/modules/financial-base/services/base-view";
import { BaseHeader } from "@/modules/financial-base/components/v2/base-header";
import { IncomeExpenseSection } from "@/modules/financial-base/components/v2/sections";
import { IngresosLeidosDelMes } from "@/modules/financial-base/components/v2/ingresos-leidos";
import { isCurrentMonth } from "@/modules/financial-base/engine/period";
import { userToday } from "@/lib/time/user-time";

/** Ingresos — ruta propia. Lee del mismo modelo V2 (budget_items + transactions). */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; range?: string }>;
}) {
  const sp = await searchParams;
  // El tab de Ingresos siempre pasa un rango (default "3m"); las demás rutas
  // omiten el rango y conservan la ventana mensual/6-meses por defecto. #98: con
  // "1m" el histórico era un único punto y caía a "no hay suficiente historial".
  const view = await loadBaseView(sp.period, sp.range ?? "3m");

  if (!view) {
    return (
      <div className="auth-msg warn" style={{ margin: 0 }}>
        Conecta Supabase para gestionar tus ingresos.
      </div>
    );
  }

  const enCurso = isCurrentMonth(view.period, await userToday());

  return (
    <div className="grid">
      <BaseHeader
        title="Ingresos"
        sub="Planificado vs real y registro del mes."
        period={view.period}
      />
      {/* Ingresos, leídos: solo del mes EN CURSO (lo esperado, lo que falta y la estimación del
          mes que sigue no significan nada sobre un mes cerrado). Por streaming: lee trece meses y
          no tiene por qué demorar la tabla de abajo. */}
      {enCurso ? (
        <Suspense fallback={null}>
          <IngresosLeidosDelMes />
        </Suspense>
      ) : null}
      <IncomeExpenseSection view={view} kind="income" />
    </div>
  );
}
