import { pushEnabled } from "@/lib/flags";
import { getAccountInfo } from "@/modules/account/services/account-service";

import { HomeAddLauncher } from "../../../components/home-add-launcher";
import { AvisosDeCuentaV2 } from "../../../components/v2/cuenta-ajustes-v2";
import { SeccionDeCuentaV2, TarjetaDeFilasV2 } from "../../../components/v2/cuenta-v2";
import { ConfiguracionManager } from "../configuracion-manager";
import { exigirShellV2, propsDeConfiguracion } from "../datos-de-seccion";

/** Cuenta › Avisos: en la app, por correo, en este teléfono, y probar el correo (PR 5). */
export const dynamic = "force-dynamic";

export default async function AvisosDeCuenta() {
  exigirShellV2();
  const acc = await getAccountInfo();
  return (
    <div className="m-scroll">
      <SeccionDeCuentaV2 id="avisos" nombre="Avisos">
        <TarjetaDeFilasV2>
          <AvisosDeCuentaV2
            avisos={{
              inApp: acc.notifications.inApp,
              email: acc.notifications.email,
              push: acc.notifications.push,
            }}
            avisoDeGastos={pushEnabled() ? acc.avisoDeGastos : null}
          />
        </TarjetaDeFilasV2>
        <ConfiguracionManager {...propsDeConfiguracion(acc, { bloques: ["probar-correo"] })} />
      </SeccionDeCuentaV2>
      <HomeAddLauncher />
    </div>
  );
}
