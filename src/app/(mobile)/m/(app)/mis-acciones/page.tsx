import { redirect } from "next/navigation";

import { mShellV2Enabled } from "@/lib/flags";
import { resolveUserTz, userToday, ymdInTz } from "@/lib/time/user-time";
import { getActionPlan, getActionProgress, getDecisionsView } from "@/modules/actions";
import { SurplusDecision } from "@/modules/wealth";

import { HomeAddLauncher } from "../../components/home-add-launcher";
import { MobileHeader } from "../../components/mobile-header";
import { AccionV2 } from "../../components/v2/accion-v2";
import { HoyAccionesV2 } from "../../components/v2/hoy-acciones-v2";
import { HoyProgresoV2 } from "../../components/v2/hoy-progreso-v2";
import { exigirSesionMovil } from "../../lib/exigir-sesion";
import { buscarAccion } from "../../lib/hoy-acciones-v2";
import { getHoyProgresoV2 } from "../../lib/hoy-progreso-datos";
import { inicialDeLaCuenta } from "../../lib/inicial-v2";
import { AccionesManager } from "./acciones-manager";

/**
 * /m/mis-acciones — la gemela móvil de "Mis acciones". Mismos motores, mismos números, misma
 * clave de acción: lo que se marca acá desaparece en la web y al revés.
 *
 * El comparador del excedente se renderiza en el servidor (<SurplusDecision/>) y viaja como
 * nodo: en móvil se envuelve para que respire, pero el cálculo es UNO solo. es-MX "tú".
 */
export const dynamic = "force-dynamic"; // datos por sesión

export default async function MobileMisAcciones({
  searchParams,
}: {
  searchParams: Promise<{ accion?: string; tab?: string }>;
}) {
  const { accion, tab } = await searchParams;
  await exigirSesionMovil();

  // Shell v2 (decisión 20): Hoy · Progreso ES el mockup `Hoy-Progreso.dc.html`.
  if (mShellV2Enabled() && tab === "progreso") {
    const [vm, inicial, cierre, ruta] = await Promise.all([
      getHoyProgresoV2(),
      inicialDeLaCuenta(),
      // La comparación va literal, y no por `ritualCierreEnabled()`, para que el compilador la
      // resuelva y descarte el import: apagada, la ruta no lleva su JS ni pregunta nada.
      process.env.NEXT_PUBLIC_RITUAL_CIERRE === "1"
        ? import("../../components/v2/cierre-del-mes-entrada-v2").then((m) => m.entradaDelCierre())
        : undefined,
      // Literal por lo mismo.
      process.env.NEXT_PUBLIC_RUTA === "1"
        ? import("../../components/v2/ruta-entrada-v2").then((m) => m.entradaDeLaRuta())
        : undefined,
    ]);
    // Literal, y no `capsulasEnabled()`: apagada, el compilador descarta el import (ver next.config).
    const capsula =
      process.env.NEXT_PUBLIC_CAPSULAS === "1"
        ? await import("../../components/v2/capsula-entrada-v2").then((m) =>
            m.capsulaDe({ lugar: "progreso", meses: vm.barras, hayOtroAviso: Boolean(cierre) }),
          )
        : undefined;
    return (
      <div className="m-scroll">
        <HoyProgresoV2 vm={vm} inicial={inicial} cierre={cierre} capsula={capsula} ruta={ruta} />
        <HomeAddLauncher />
      </div>
    );
  }

  // Y Hoy · Acciones ES el mockup `Hoy-Acciones.dc.html`; cada acción se abre en la página
  // empujada de `Movimiento.dc.html`.
  if (mShellV2Enabled()) {
    const [plan, progress, hoyISO, tz, inicial] = await Promise.all([
      getActionPlan(),
      getActionProgress(),
      userToday(),
      resolveUserTz(),
      inicialDeLaCuenta(),
    ]);

    if (accion) {
      const pedida = buscarAccion(plan, accion);
      // Una acción que ya no está (se hizo, se descartó, dejó de aplicar) no tiene detalle.
      if (!pedida) redirect("/m/mis-acciones");
      return (
        <div className="m-scroll">
          <AccionV2 action={pedida} />
        </div>
      );
    }

    const fechasHechas = progress.done.map((s) => {
      const { year, month, day } = ymdInTz(tz, new Date(s.updatedAt));
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    });
    return (
      <div className="m-scroll">
        <HoyAccionesV2 plan={plan} fechasHechas={fechasHechas} hoyISO={hoyISO} inicial={inicial} />
        <HomeAddLauncher />
      </div>
    );
  }

  const [plan, progress, decisions] = await Promise.all([
    getActionPlan(),
    getActionProgress(),
    getDecisionsView(),
  ]);

  return (
    <div className="m-scroll">
      <div className="m-pad">
        <MobileHeader
          variant="inner"
          eyebrow="Resumen"
          title="Mis acciones"
          backHref="/m"
          backLabel="Volver a Inicio"
        />
        <AccionesManager
          plan={plan}
          progress={progress}
          decisions={decisions}
          comparador={
            <div className="m-acc-embed">
              <SurplusDecision report={decisions.surplus} />
            </div>
          }
        />
      </div>
    </div>
  );
}
