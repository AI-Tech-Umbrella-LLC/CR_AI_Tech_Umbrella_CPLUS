import { notFound, redirect } from "next/navigation";

import { mShellV2Enabled } from "@/lib/flags";
import { formatMoney } from "@/lib/format";
import { loadBaseView } from "@/modules/financial-base/services/base-view";

import { HomeAddLauncher } from "../../../../components/home-add-launcher";
import { FlujoSobreV2 } from "../../../../components/v2/flujo-sobre-v2";
import { getFlujoSobreV2 } from "../../../../lib/flujo-sobre-datos";

/**
 * /m/gastos/sobre/[id] — el detalle de un sobre (mockup `Flujo-Sobre.dc.html`). Es una pantalla
 * del shell v2: con la bandera apagada no existe, y vuelve a Gastos.
 */
export const dynamic = "force-dynamic"; // datos por sesión

const GASTOS = "/m/gastos";

export default async function MobileSobre({ params }: { params: Promise<{ id: string }> }) {
  if (!mShellV2Enabled()) redirect(GASTOS);
  const { id } = await params;

  // La carga de siempre va primero: es la que materializa el mes.
  const view = await loadBaseView();
  if (!view) redirect(GASTOS);

  const fmt = (n: number) => formatMoney(n, view.currency, 0);
  const vm = await getFlujoSobreV2(decodeURIComponent(id), view, fmt);
  if (!vm) notFound();

  return (
    <div className="m-scroll">
      <FlujoSobreV2
        vm={vm}
        fmt={fmt}
        hrefVolver={GASTOS}
        hrefBalancear={`${GASTOS}?administrar=1`}
        hrefMovimientos="/m/transacciones"
        ajuste={vm.ajuste}
      />
      <HomeAddLauncher />
    </div>
  );
}
