import { getAccountInfo } from "@/modules/account/services/account-service";

import { HomeAddLauncher } from "../../../components/home-add-launcher";
import { CandadoDeCuentaV2, ExportarDatosV2 } from "../../../components/v2/cuenta-ajustes-v2";
import { SeccionDeCuentaV2, TarjetaDeFilasV2 } from "../../../components/v2/cuenta-v2";
import { ConfiguracionManager } from "../configuracion-manager";
import { exigirShellV2, propsDeConfiguracion } from "../datos-de-seccion";

/**
 * Cuenta › Seguridad y privacidad: el candado, la contraseña, bajarse los datos y, al final y
 * aparte, borrar los datos o la cuenta (PR 5).
 */
export const dynamic = "force-dynamic";

export default async function SeguridadDeCuenta() {
  exigirShellV2();
  const acc = await getAccountInfo();
  return (
    <div className="m-scroll">
      <SeccionDeCuentaV2 id="seguridad" nombre="Seguridad y privacidad">
        <TarjetaDeFilasV2>
          <CandadoDeCuentaV2 />
          <ExportarDatosV2 />
        </TarjetaDeFilasV2>
        <ConfiguracionManager
          {...propsDeConfiguracion(acc, { bloques: ["contrasena", "borrar"] })}
        />
      </SeccionDeCuentaV2>
      <HomeAddLauncher />
    </div>
  );
}
