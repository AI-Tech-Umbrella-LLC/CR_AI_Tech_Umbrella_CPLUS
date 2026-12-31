import { getAccountInfo } from "@/modules/account/services/account-service";

import { HomeAddLauncher } from "../../../components/home-add-launcher";
import { ExportarDatosV2 } from "../../../components/v2/cuenta-ajustes-v2";
import { SeccionDeCuentaV2, SubtituloV2, TarjetaDeFilasV2 } from "../../../components/v2/cuenta-v2";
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
        {/* Ola 1 del doc 24 (aprobada por Memo el 31-dic): lo legal, tus datos y, al final, borrar.
            Quien va a borrar la cuenta suele querer leer antes qué pasa con sus datos. */}
        <ConfiguracionManager {...propsDeConfiguracion(acc, { bloques: ["legal"] })} />
        <SubtituloV2>Tus datos</SubtituloV2>
        <TarjetaDeFilasV2>
          <ExportarDatosV2 />
        </TarjetaDeFilasV2>
        <ConfiguracionManager {...propsDeConfiguracion(acc, { bloques: ["borrar"] })} />
        {/* Identidad del build: en dos segundos se sabe si esto es producción o un build raro. */}
        <BuildIdentity />
      </SeccionDeCuentaV2>
      <HomeAddLauncher />
    </div>
  );
}
