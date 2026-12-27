"use client";

import { HelpTip } from "@/components/shared/help-tip";
import { filasDeGasto } from "@/lib/notifications/filas-de-gasto";
import type { AjustesDeGasto } from "@/lib/notifications/preferences";

import { NotifToggle } from "./configuracion-manager";

/**
 * Las filas del aviso de gastos en «Notificaciones». Archivo aparte porque se carga solo con la
 * bandera de push prendida: apagada, Perfil no pesa más.
 */
export function AvisosDeGasto({ ajustes }: { ajustes: AjustesDeGasto }) {
  return filasDeGasto(ajustes).map((f) => (
    <NotifToggle
      key={f.id}
      row={{
        key: f.id,
        label: f.nombre,
        hint: f.nota,
        ayuda: <HelpTip text={f.ayuda} label={`Qué hace «${f.nombre}»`} />,
      }}
      initial={ajustes[f.id]}
    />
  ));
}
