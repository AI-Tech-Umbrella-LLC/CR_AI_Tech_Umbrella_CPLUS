import { notFound } from "next/navigation";

import {
  ControlWizard,
  CrecimientoWizard,
  DefensaWizard,
  PresupuestoWizard,
  getSetupSnapshot,
  isSetupWizardId,
} from "@/modules/setup";
import { MobileHeader } from "../../../components/mobile-header";
import { MPanelBloqueado } from "../../../components/m-panel-bloqueado";
import { exigirSesionMovil } from "../../../lib/exigir-sesion";
import { tieneCrecimiento } from "@/lib/auth/crecimiento";

/**
 * /m/configurar/[wizard] — los MISMOS cuatro asistentes que la web.
 *
 * Paridad real: se monta el mismo componente con `skin="mobile"`, así que los
 * pasos, las validaciones, las sugerencias y los actions son idénticos; lo
 * único distinto es la piel (mobile.css) y el destino de "Después".
 */
export const dynamic = "force-dynamic"; // datos por sesión

const TITLES: Record<string, string> = {
  presupuesto: "Presupuesto",
  control: "Control",
  defensa: "Defensa",
  crecimiento: "Crecimiento",
};

export default async function MobileConfigurarPage({
  params,
}: {
  params: Promise<{ wizard: string }>;
}) {
  const { wizard } = await params;
  if (!isSetupWizardId(wizard)) notFound();

  await exigirSesionMovil();
  const [snapshot, conCrecimiento] = await Promise.all([getSetupSnapshot(), tieneCrecimiento()]);
  const exitHref = "/m";

  return (
    <div className="m-scroll">
      <div className="m-pad">
        <MobileHeader
          variant="inner"
          eyebrow="Configuración"
          title={TITLES[wizard] ?? "Configuración"}
          backHref="/m"
          backLabel="Volver a Inicio"
        />
        {wizard === "presupuesto" ? (
          <PresupuestoWizard snapshot={snapshot} skin="mobile" exitHref={exitHref} />
        ) : wizard === "control" ? (
          <ControlWizard snapshot={snapshot} skin="mobile" exitHref={exitHref} />
        ) : wizard === "defensa" ? (
          <DefensaWizard
            snapshot={snapshot}
            skin="mobile"
            exitHref={exitHref}
            conSeguros={conCrecimiento}
          />
        ) : conCrecimiento ? (
          <CrecimientoWizard snapshot={snapshot} skin="mobile" exitHref={exitHref} />
        ) : (
          // Abrir la dirección a mano sin Crecimiento muestra el bloqueo, no el formulario.
          <MPanelBloqueado panel="inversiones" />
        )}
      </div>
    </div>
  );
}
