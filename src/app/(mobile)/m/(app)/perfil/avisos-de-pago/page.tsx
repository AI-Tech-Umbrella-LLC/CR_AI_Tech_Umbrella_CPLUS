import { notFound } from "next/navigation";

import { getUser, isSupabaseConfigured } from "@/lib/auth/session";
import { androidAvisosEnabled, mShellV2Enabled } from "@/lib/flags";
import { planIncluyeAvisos } from "@/modules/account/services/avisos-android-service";

import { AvisosDePagoV2 } from "../../../components/v2/avisos-de-pago-v2";

/**
 * /m/perfil/avisos-de-pago — solo para la app de Android. Con la bandera apagada no existe; en un
 * navegador, en el iPhone o en un binario sin el plugin, la pantalla vuelve a Cuenta sin pintar.
 */
export const metadata = { title: "Pagos por notificación" };

export const dynamic = "force-dynamic"; // depende de la sesión y del plan

export default async function MobileAvisosDePago() {
  if (!androidAvisosEnabled() || !mShellV2Enabled() || !isSupabaseConfigured()) notFound();
  const user = await getUser();
  if (!user) notFound();
  return (
    <div className="m-scroll">
      <AvisosDePagoV2 userId={user.id} planIncluye={await planIncluyeAvisos()} />
    </div>
  );
}
