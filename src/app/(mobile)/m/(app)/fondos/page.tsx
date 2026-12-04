import { redirect } from "next/navigation";

import { mShellV2Enabled } from "@/lib/flags";

import { HomeAddLauncher } from "../../components/home-add-launcher";
import { PlanesFondosV2 } from "../../components/v2/planes-fondos-v2";
import { inicialDeLaCuenta } from "../../lib/inicial-v2";
import { getPlanesFondosV2 } from "../../lib/planes-fondos-datos";

/**
 * /m/fondos — Planes · Fondos, la tercera vista de Planes. Es una pantalla NUEVA del shell v2
 * (decisión 20): el mockup `Planes-Fondos.dc.html`. Sin el shell v2 no existe: los fondos siguen
 * donde estaban, en Protección.
 */
export const dynamic = "force-dynamic"; // datos por sesión

export default async function MobileFondos() {
  if (!mShellV2Enabled()) redirect("/m/proteccion#fondos");

  const [datos, inicial] = await Promise.all([getPlanesFondosV2(), inicialDeLaCuenta()]);
  return (
    <div className="m-scroll">
      <PlanesFondosV2
        datos={datos}
        inicial={inicial}
        hrefAdministrar="/m/proteccion?administrar=1#fondos"
      />
      <HomeAddLauncher />
    </div>
  );
}
