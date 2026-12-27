"use client";

import { HelpTip } from "@/components/shared/help-tip";
import { FILA_DE_GASTOS } from "@/lib/notifications/fila-de-gastos";

import { NotifToggle } from "./configuracion-manager";

/**
 * La fila del aviso de gastos en «Notificaciones». Archivo aparte porque se carga solo con la bandera
 * de push prendida: apagada, Perfil no pesa más.
 */
export function AvisoDeGastos({ prendido }: { prendido: boolean }) {
  const { ayuda, ...fila } = FILA_DE_GASTOS;
  return (
    <NotifToggle
      row={{ ...fila, ayuda: <HelpTip text={ayuda} label={`Qué hace «${fila.label}»`} /> }}
      initial={prendido}
    />
  );
}
