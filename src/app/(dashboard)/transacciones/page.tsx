import { loadBaseView } from "@/modules/financial-base/services/base-view";
import { leerPagosPorRevisar } from "@/modules/financial-base/services/ingest-proposals-view";
import { BaseHeader } from "@/modules/financial-base/components/v2/base-header";
import { TransaccionesSection } from "@/modules/financial-base/components/v2/sections";
import { FaltaMontoCard } from "@/modules/financial-base/components/v2/falta-monto-card";
import { ANCLA_POR_REVISAR } from "@/modules/financial-base/components/v2/pagos-por-revisar-aviso";
import { PorRevisarCard } from "@/modules/financial-base/components/v2/por-revisar-card";
import { selectableCategoryLeaves } from "@/modules/financial-base/engine/classify";

/** Transacciones — ruta propia. Lee del mismo modelo V2 (transactions). */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const sp = await searchParams;
  const view = await loadBaseView(sp.period);

  if (!view) {
    return (
      <div className="auth-msg warn" style={{ margin: 0 }}>
        Conecta Supabase para ver tus transacciones.
      </div>
    );
  }

  // Bandeja "Por revisar" (best-effort: si falla la lectura, no rompe la página).
  const { proposals, sinMonto } = await leerPagosPorRevisar();

  return (
    <div className="grid">
      <BaseHeader
        title="Transacciones"
        sub="Todos tus movimientos del periodo."
        period={view.period}
      />
      {/* Solo con algo que revisar: vacío, el contenedor sumaría una separación a la grilla. */}
      {proposals.length + sinMonto.length > 0 ? (
        <div className="grid" id={ANCLA_POR_REVISAR} style={{ scrollMarginTop: 90 }}>
          <FaltaMontoCard pagos={sinMonto} />
          <PorRevisarCard
            proposals={proposals}
            categories={selectableCategoryLeaves(view.categories)}
            accounts={view.accounts}
          />
        </div>
      ) : null}
      <TransaccionesSection view={view} />
    </div>
  );
}
