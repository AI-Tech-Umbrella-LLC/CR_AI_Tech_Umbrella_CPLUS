import { redirect } from "next/navigation";

import { mShellV2Enabled } from "@/lib/flags";
import { formatMoney } from "@/lib/format";
import { loadBaseView } from "@/modules/financial-base/services/base-view";

import { HomeAddLauncher } from "../../components/home-add-launcher";
import { FlujoRecurrentesV2 } from "../../components/v2/flujo-recurrentes-v2";
import { getFlujoRecurrentesV2 } from "../../lib/flujo-recurrentes-datos";

/**
 * /m/recurrentes — Flujo · Recurrentes, la quinta vista de Flujo. Es una pantalla NUEVA del shell
 * v2 (decisión 20): el mockup `Flujo-Recurrentes.dc.html`. Sin el shell v2 no existe: vuelve al
 * resumen de Flujo.
 */
export const dynamic = "force-dynamic"; // datos por sesión

const RUTA = "/m/recurrentes";

export default async function MobileRecurrentes({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  if (!mShellV2Enabled()) redirect("/m/mi-base-financiera");

  // La carga de siempre va primero: es la que materializa el mes (ingresos recurrentes y líneas
  // derivadas), y los compromisos se leen de esas líneas. Una cuenta sin base va a registrarla.
  const view = await loadBaseView();
  if (!view) redirect("/m/mi-base-financiera");

  const { mes } = await searchParams;
  const datos = await getFlujoRecurrentesV2(mes, RUTA);
  return (
    <div className="m-scroll">
      <FlujoRecurrentesV2 datos={datos} fmt={(n) => formatMoney(n, datos.moneda, 0)} />
      <HomeAddLauncher />
    </div>
  );
}
