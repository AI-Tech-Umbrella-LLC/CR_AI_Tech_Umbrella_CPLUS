import { HomeAddLauncher } from "../../../components/home-add-launcher";
import { AparienciaDeCuentaV2 } from "../../../components/v2/cuenta-ajustes-v2";
import { SeccionDeCuentaV2 } from "../../../components/v2/cuenta-v2";
import { exigirShellV2 } from "../datos-de-seccion";

/**
 * Cuenta › Apariencia y accesibilidad: el tema, reducir el movimiento y la transparencia, ocultar
 * los montos al abrir y las insignias de la barra (PR 5). Todo vive en el teléfono.
 */
export const dynamic = "force-dynamic";

export default function AparienciaDeCuenta() {
  exigirShellV2();
  return (
    <div className="m-scroll">
      <SeccionDeCuentaV2 id="apariencia" nombre="Apariencia y accesibilidad">
        <div className="mk-card" style={{ padding: "0 16px" }}>
          <AparienciaDeCuentaV2 />
        </div>
      </SeccionDeCuentaV2>
      <HomeAddLauncher />
    </div>
  );
}
