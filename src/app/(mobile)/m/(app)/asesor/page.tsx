import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { mShellV2Enabled } from "@/lib/flags";

import { HomeAddLauncher } from "../../components/home-add-launcher";
import { AsesorV2 } from "../../components/v2/asesor-v2";
import { getAsesorV2 } from "../../lib/asesor-datos";
import { exigirSesionMovil } from "../../lib/exigir-sesion";

/**
 * /m/asesor — el Asesor, el quinto núcleo de la barra. Es una pantalla NUEVA del shell v2
 * (decisión 20): el mockup `Asesor.dc.html`, con la barra inferior y el botón de registrar, que el
 * mockup dibuja también acá. Sin el shell v2 no existe: el asistente sigue en `/m/asistente`, a
 * pantalla completa y fuera de este grupo, tal como está.
 */
export const dynamic = "force-dynamic"; // datos por sesión
export const metadata: Metadata = { title: "Asesor · CARTERA+" };

export default async function MobileAsesor({
  searchParams,
}: {
  searchParams: Promise<{ consulta?: string; dictar?: string }>;
}) {
  const { consulta, dictar } = await searchParams;
  // La pregunta ya redactada que llega por `?consulta=` (calculadora de préstamos) viaja igual.
  const cola = consulta ? `?consulta=${encodeURIComponent(consulta)}` : "";
  if (!mShellV2Enabled()) redirect(`/m/asistente${cola}`);

  await exigirSesionMovil();
  const datos = await getAsesorV2();
  return (
    <div className="m-scroll">
      {/* `?dictar=1` (el botón «Dictar» de la hoja de registrar) deja el cursor en el campo: el
          teclado del teléfono trae el micrófono, y el Asesor propone el movimiento. */}
      <AsesorV2 datos={datos} borrador={consulta} alCampo={Boolean(dictar)} />
      <HomeAddLauncher />
    </div>
  );
}
