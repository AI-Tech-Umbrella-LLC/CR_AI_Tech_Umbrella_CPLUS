import { isSupabaseConfigured } from "@/lib/auth/session";
import { getMyReferral, getMyReferralsList } from "@/lib/referrals/service";
import { MisReferidos } from "@/components/referrals/mis-referidos";
import { ReferralCard } from "@/components/referrals/referral-card";
import { getAccountInfo } from "@/modules/account/services/account-service";
import { getDetalleSuscripcion } from "@/modules/account/services/subscription-detail";

import { MContentCard, MSectionHeader } from "../../../components/content-kit";
import { HomeAddLauncher } from "../../../components/home-add-launcher";
import { SeccionDeCuentaV2 } from "../../../components/v2/cuenta-v2";
import { PlanYFacturacionV2 } from "../../../components/ver-planes-navegador";
import { quienPaga } from "../../../lib/quien-paga";
import { ConfiguracionManager } from "../configuracion-manager";
import { datosDelHogar, exigirShellV2, propsDeConfiguracion } from "../datos-de-seccion";
import { FilaDelPlan, origenDelPago } from "../plan-de-la-cuenta";
import { SuscripcionTienda } from "../suscripcion-tienda";

/** Cuenta › Plan y hogar: el plan y su uso, la tienda o la web, el hogar y los referidos (PR 5). */
export const dynamic = "force-dynamic";

export default async function PlanYHogarDeCuenta() {
  exigirShellV2();
  const acc = await getAccountInfo();
  const [detalle, pago, paga, hogar, referral] = await Promise.all([
    getDetalleSuscripcion(acc).catch(() => null),
    origenDelPago(),
    quienPaga(),
    datosDelHogar(),
    isSupabaseConfigured() ? getMyReferral().catch(() => null) : Promise.resolve(null),
  ]);
  const referidos = referral ? await getMyReferralsList().catch(() => []) : [];
  return (
    <div className="m-scroll">
      <SeccionDeCuentaV2 id="plan-y-hogar" nombre="Plan y hogar">
        <MContentCard style={{ marginBottom: 14 }}>
          <FilaDelPlan acc={acc} detalle={detalle} />
        </MContentCard>
        {/* Quien hereda el plan del hogar no cambia una suscripción que no paga. */}
        <SuscripcionTienda
          origen={pago.origen}
          plataformaTienda={acc.heredadoDe ? null : pago.plataformaTienda}
        />
        {/* Solo en un navegador, para quien no paga en la tienda ni hereda el plan. */}
        {paga?.tipo === "web" ? <PlanYFacturacionV2 /> : null}
        <ConfiguracionManager {...propsDeConfiguracion(acc, { ...hogar, bloques: ["hogar"] })} />
        {referral ? (
          <>
            <MSectionHeader title="Invitá a alguien" />
            <MContentCard style={{ marginBottom: 14 }}>
              <ReferralCard code={referral.code} count={referral.count} skin="mobile" />
              <MisReferidos items={referidos} skin="mobile" />
            </MContentCard>
          </>
        ) : null}
      </SeccionDeCuentaV2>
      <HomeAddLauncher />
    </div>
  );
}
