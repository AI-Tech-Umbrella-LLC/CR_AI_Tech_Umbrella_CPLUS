import { loadBaseView } from "@/modules/financial-base/services/base-view";
import {
  listMisPagosSinMonto,
  listMyPendingProposals,
  type PendingProposalView,
} from "@/modules/financial-base/services/ingest-proposals-view";
import { listBancosCallados } from "@/modules/financial-base/services/correo-callado-service";
import { listRegistradosSolos } from "@/modules/financial-base/services/registro-solo-service";
import { BaseHeader } from "@/modules/financial-base/components/v2/base-header";
import { TransaccionesSection } from "@/modules/financial-base/components/v2/sections";
import { CorreoCalladoCard } from "@/modules/financial-base/components/v2/correo-callado-card";
import { EntraronSolosCard } from "@/modules/financial-base/components/v2/entraron-solos-card";
import { FaltaMontoCard } from "@/modules/financial-base/components/v2/falta-monto-card";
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
  let proposals: PendingProposalView[] = [];
  try {
    proposals = await listMyPendingProposals();
  } catch {
    proposals = [];
  }
  const [sinMonto, solos, callados] = await Promise.all([
    listMisPagosSinMonto(),
    listRegistradosSolos(),
    listBancosCallados(),
  ]);

  return (
    <div className="grid">
      <BaseHeader
        title="Transacciones"
        sub="Todos tus movimientos del periodo."
        period={view.period}
      />
      <CorreoCalladoCard bancos={callados} piel="web" />
      <FaltaMontoCard pagos={sinMonto} />
      <PorRevisarCard
        proposals={proposals}
        categories={selectableCategoryLeaves(view.categories)}
        accounts={view.accounts}
      />
      <EntraronSolosCard filas={solos} />
      <TransaccionesSection view={view} />
    </div>
  );
}
