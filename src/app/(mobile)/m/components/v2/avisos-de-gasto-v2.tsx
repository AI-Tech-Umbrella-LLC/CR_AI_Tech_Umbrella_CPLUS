"use client";

import { HelpTip } from "@/components/shared/help-tip";
import { filasDeGasto } from "@/lib/notifications/filas-de-gasto";
import type { AjusteDeGasto, AjustesDeGasto } from "@/lib/notifications/preferences";

import { FilaConInterruptor } from "./cuenta-ajustes-v2";

/**
 * Las filas del aviso de gastos en la hoja «Avisos». Archivo aparte porque se carga solo con la
 * bandera de push prendida: apagada, la pantalla de Cuenta no pesa más.
 */
export function AvisosDeGastoV2({
  ajustes,
  quieto,
  alCambiar,
}: {
  ajustes: AjustesDeGasto;
  quieto: boolean;
  alCambiar: (id: AjusteDeGasto, prendido: boolean) => void;
}) {
  return filasDeGasto(ajustes).map((f) => (
    <FilaConInterruptor
      key={f.id}
      nombre={f.nombre}
      nota={f.nota}
      ayuda={<HelpTip text={f.ayuda} label={`Qué hace «${f.nombre}»`} />}
      prendido={ajustes[f.id]}
      quieto={quieto}
      alCambiar={(prendido) => alCambiar(f.id, prendido)}
    />
  ));
}
