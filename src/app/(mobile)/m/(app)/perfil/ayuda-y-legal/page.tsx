import { getAccountInfo } from "@/modules/account/services/account-service";

import { HomeAddLauncher } from "../../../components/home-add-launcher";
import { SeccionDeCuentaV2 } from "../../../components/v2/cuenta-v2";
import { BuildIdentity } from "../build-identity";
import { ConfiguracionManager } from "../configuracion-manager";
import { exigirShellV2, propsDeConfiguracion } from "../datos-de-seccion";

/** Cuenta › Ayuda y legal: privacidad, términos, cómo eliminar la cuenta y la versión (PR 5). */
export const dynamic = "force-dynamic";

export default async function AyudaYLegalDeCuenta() {
  exigirShellV2();
  const acc = await getAccountInfo();
  return (
    <div className="m-scroll">
      <SeccionDeCuentaV2 id="ayuda-y-legal" nombre="Ayuda y legal">
        <ConfiguracionManager {...propsDeConfiguracion(acc, { bloques: ["legal"] })} />
        {/* Identidad del build: en dos segundos se sabe si esto es producción o un build raro. */}
        <BuildIdentity />
      </SeccionDeCuentaV2>
      <HomeAddLauncher />
    </div>
  );
}
