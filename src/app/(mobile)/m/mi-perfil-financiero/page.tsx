import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { tieneCrecimiento } from "@/lib/auth/crecimiento";
import { getUser } from "@/lib/auth/session";
import { mShellV2Enabled } from "@/lib/flags";
import { getDraft, buildDiagnosis } from "@/modules/personal-profile";
import { RISK_DISPLAY } from "@/modules/personal-profile/constants";
import type { ProfileDraft } from "@/modules/personal-profile/types";

import { CrecimientoBloqueadoProvider } from "../components/crecimiento-context";
import { MobileProfileWizard } from "../perfil-financiero/mobile-profile-wizard";
import { MobileProfileResults } from "./mobile-profile-results";

/**
 * /m/mi-perfil-financiero — paridad con la web /mi-perfil-financiero ("Mi Perfil
 * Financiero", nombre exacto de nav.ts). Replica el patrón de la web con la MISMA
 * condición: si el draft está vacío → wizard; si no → resultados del ADN financiero.
 * Reutiliza getDraft + buildDiagnosis del módulo y el wizard ya existente
 * (/m/perfil-financiero, que sigue disponible para editar). es-MX "tú", tema claro.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tu ADN financiero · CARTERA+" };

export default async function MobileMiPerfilFinanciero() {
  const user = await getUser();
  if (!user) redirect("/m/login");

  let draft: ProfileDraft = {};
  try {
    draft = await getDraft();
  } catch {
    draft = {};
  }

  // Misma condición que la web: draft vacío ⇒ aún no empezó ⇒ wizard.
  if (Object.keys(draft).length === 0) {
    return (
      <div className="m-scroll m-scroll-flush">
        <div className="m-pad">
          <MobileProfileWizard initialDraft={draft} />
        </div>
      </div>
    );
  }

  const diagnosis = buildDiagnosis(draft);
  // Literal, y no `capsulasEnabled()`: apagada, el compilador descarta el import (ver next.config).
  // Esta pantalla todavía es la de siempre: el chip va con el botón de su kit, de 44 px o más.
  const capsula =
    process.env.NEXT_PUBLIC_CAPSULAS === "1" && mShellV2Enabled() && diagnosis.archetypeLabel
      ? await import("../components/v2/capsula-entrada-v2").then((m) =>
          m.capsulaDe(
            {
              lugar: "perfil",
              riesgo: RISK_DISPLAY[diagnosis.riskClass],
              arquetipo: diagnosis.archetypeLabel!,
            },
            "m-btn m-btn-ghost",
          ),
        )
      : undefined;
  // Esta pantalla lleva el menú ☰ pero cuelga fuera de `(app)`: los candados los pone ella.
  return (
    <CrecimientoBloqueadoProvider value={!(await tieneCrecimiento())}>
      <MobileProfileResults draft={draft} diagnosis={diagnosis} capsula={capsula} />
    </CrecimientoBloqueadoProvider>
  );
}
