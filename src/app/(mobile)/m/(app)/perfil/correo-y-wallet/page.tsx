import { getAccountInfo } from "@/modules/account/services/account-service";

import { HomeAddLauncher } from "../../../components/home-add-launcher";
import { SeccionDeCuentaV2, SubtituloV2, TarjetaDeFilasV2 } from "../../../components/v2/cuenta-v2";
import { ConfiguracionManager } from "../configuracion-manager";
import { datosDeCorreoYWallet, exigirShellV2, propsDeConfiguracion } from "../datos-de-seccion";

/**
 * Cuenta › Correo y Wallet: la dirección para los correos del banco, el atajo de Apple Wallet y
 * el lugar de «Conectar mi Wallet» (doc 23), apagado hasta que exista la capa nativa (PR 5).
 */
export const dynamic = "force-dynamic";

export default async function CorreoYWalletDeCuenta() {
  exigirShellV2();
  const [acc, extra] = await Promise.all([getAccountInfo(), datosDeCorreoYWallet()]);
  return (
    <div className="m-scroll">
      <SeccionDeCuentaV2 id="correo-y-wallet" nombre="Correo y Wallet">
        <ConfiguracionManager
          {...propsDeConfiguracion(acc, {
            ...extra,
            bloques: ["correos-del-banco", "apple-wallet"],
          })}
        />
        <SubtituloV2>Próximamente</SubtituloV2>
        <TarjetaDeFilasV2>
          {/* Doc 23 (Plan B, aprobado por Memo el 28-dic): un App Intent nativo con la guía de
              unos cinco toques. Mientras no exista, la fila se ve y no se toca. */}
          <div className="mk-row" aria-disabled="true" data-conectar-wallet-v2>
            <div className="mk-t">
              <b>Conectar mi Wallet</b>
              <span>Tus pagos con Apple Pay, en unos toques</span>
            </div>
            <span className="mk-chip">Pronto</span>
          </div>
        </TarjetaDeFilasV2>
      </SeccionDeCuentaV2>
      <HomeAddLauncher />
    </div>
  );
}
