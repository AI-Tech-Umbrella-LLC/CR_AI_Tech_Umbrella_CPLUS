import { leerConstancia } from "@/lib/constancia/leer";

import { constanciaV2 } from "../../lib/constancia-v2";
import { ConstanciaPerezosa } from "./constancia-perezosa";

/**
 * El chip de constancia de la cabecera de Hoy, con sus datos. Se lee aparte y dentro de `Suspense`:
 * Hoy no lo espera. Si no se pudo leer, no se pinta nada. `HoyPanelV2` lo monta solo con
 * NEXT_PUBLIC_CONSTANCIA encendida.
 */
export async function ConstanciaDeHoy() {
  const constancia = await leerConstancia();
  return constancia ? <ConstanciaPerezosa vm={constanciaV2(constancia)} /> : null;
}
