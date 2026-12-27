import "server-only";

import { Suspense, type ReactNode } from "react";

import { getRutaV2 } from "../../lib/ruta-datos";
import { RutaV2 } from "./ruta-v2";

async function RutaDeHoy() {
  const vm = await getRutaV2();
  return vm ? <RutaV2 vm={vm} /> : null;
}

/**
 * La sección «Tu ruta» de Hoy · Progreso. Va aparte de la página para que ésta la importe solo con
 * la bandera encendida, y dentro de `Suspense` porque el plan de acciones tarda: la pantalla no la
 * espera. Es lo último de la pantalla, así que al llegar no corre nada de su lugar.
 */
export function entradaDeLaRuta(): ReactNode {
  return (
    <Suspense fallback={null}>
      <RutaDeHoy />
    </Suspense>
  );
}
