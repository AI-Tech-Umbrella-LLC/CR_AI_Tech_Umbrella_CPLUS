import { tieneCrecimiento } from "@/lib/auth/crecimiento";
import { isSupabaseConfigured } from "@/lib/auth/session";
import {
  getControlSummary,
  buildDemoControlSummary,
} from "@/modules/control/services/control-service";
import { ControlDashboard } from "@/modules/control/components/control-dashboard";
import { ControlActions } from "@/modules/control/components/control-actions";
import { listCategoryTree, type CategoryNode } from "@/modules/financial-base";
// Directo y no del barrel: `@/modules/wealth` arrastra los gráficos (~190 kB) a esta pantalla.
import { DefenseFunds } from "@/modules/wealth/components/defense-funds";
import { detectLongTermObligation } from "@/modules/wealth/engine/fund-sizing";
import { getDefenseFundsReport } from "@/modules/wealth/services/fund-sizing-service";
import type { ControlSummary } from "@/modules/control/services/control-service";

/**
 * Módulo 3 — Control Financiero. El Motor de Prioridad cruza objetivos, deudas y
 * flujo libre para decidir la mejor secuencia y tu próxima mejor acción.
 */
export default async function Page() {
  const configured = isSupabaseConfigured();
  const summary: ControlSummary = configured
    ? await getControlSummary()
    : buildDemoControlSummary();
  // Árbol de categorías para agrupar "Objetivos activos" por frasco (reusa la misma
  // lista resuelta con overrides del hogar que /gastos). Demo → sin tree (Generales).
  const tree: CategoryNode[] = configured ? await listCategoryTree("expense") : [];

  // Sin Crecimiento, Defensa Patrimonial está bloqueada: los fondos de emergencia y de paz, que
  // son de todos los planes, se ven y se ajustan acá. Best-effort, igual que en Protección.
  const sinCrecimiento = configured && !(await tieneCrecimiento());
  const fondos = sinCrecimiento ? await getDefenseFundsReport().catch(() => null) : null;

  return (
    <div className="grid">
      <div
        className="card card-pad"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div className="card-title">Control financiero</div>
          <div className="card-sub">
            Vamos a revisar si tus ahorros y obligaciones trabajan a tu favor.
          </div>
        </div>
        <ControlActions
          currency={summary.currency}
          indexRates={summary.indexRates}
          fxRates={summary.fxRates}
          goals={summary.goals}
          sinCrecimiento={sinCrecimiento}
        />
      </div>

      {!configured ? (
        <div className="auth-msg warn" style={{ margin: 0 }}>
          Modo demostración con datos de ejemplo. Conecta Supabase para gestionar tus objetivos y
          deudas reales.
        </div>
      ) : null}

      <ControlDashboard summary={summary} tree={tree} sinCrecimiento={sinCrecimiento} />

      {fondos ? (
        <section id="fondos" style={{ scrollMarginTop: 90 }}>
          <DefenseFunds report={fondos} mortgageCase={detectLongTermObligation(summary.debts)} />
        </section>
      ) : null}
    </div>
  );
}
