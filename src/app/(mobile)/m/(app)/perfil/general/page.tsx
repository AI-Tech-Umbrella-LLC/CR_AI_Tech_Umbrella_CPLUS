import { getAccountInfo } from "@/modules/account/services/account-service";

import { HomeAddLauncher } from "../../../components/home-add-launcher";
import { MonedaDeCuentaV2 } from "../../../components/v2/cuenta-ajustes-v2";
import { SeccionDeCuentaV2, TarjetaDeFilasV2 } from "../../../components/v2/cuenta-v2";
import { ConfiguracionManager } from "../configuracion-manager";
import { exigirShellV2, propsDeConfiguracion, zonaHorariaGuardada } from "../datos-de-seccion";

/** Cuenta › General: la moneda principal y la zona horaria (M6 · paso 16 · PR 5). */
export const dynamic = "force-dynamic";

export default async function GeneralDeCuenta() {
  exigirShellV2();
  const [acc, timezone] = await Promise.all([getAccountInfo(), zonaHorariaGuardada()]);
  return (
    <div className="m-scroll">
      <SeccionDeCuentaV2 id="general" nombre="General">
        <TarjetaDeFilasV2>
          <MonedaDeCuentaV2 moneda={acc.currency} />
        </TarjetaDeFilasV2>
        <ConfiguracionManager
          {...propsDeConfiguracion(acc, { timezone, bloques: ["zona-horaria"] })}
        />
      </SeccionDeCuentaV2>
      <HomeAddLauncher />
    </div>
  );
}
