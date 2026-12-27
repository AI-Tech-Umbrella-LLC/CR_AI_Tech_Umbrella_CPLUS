import "server-only";

import type { ReactNode } from "react";

import { mesDelRitual, nombreDelMes } from "@/lib/cierre-ritual/engine";
import { userToday } from "@/lib/time/user-time";

import { CierreDelMesV2 } from "./cierre-del-mes-v2";

/**
 * La fila «Cerrá tu mes» si hoy —en la zona del perfil— es día de cierre; si no, nada. Va aparte
 * de la página para que ésta la importe solo con la bandera encendida.
 */
export async function entradaDelCierre(): Promise<ReactNode> {
  const mes = mesDelRitual(await userToday());
  return mes ? <CierreDelMesV2 mes={nombreDelMes(mes.month)} /> : null;
}
