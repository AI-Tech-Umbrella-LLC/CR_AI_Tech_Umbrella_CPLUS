"use client";

import { HelpTip } from "@/components/shared/help-tip";
import { FILA_DE_GASTOS } from "@/lib/notifications/fila-de-gastos";

import { FilaConInterruptor } from "./fila-con-interruptor-v2";

/**
 * La fila del aviso de gastos en la hoja «Avisos». Archivo aparte porque se carga solo con la bandera
 * de push prendida: apagada, la pantalla de Cuenta no pesa más.
 */
export function AvisoDeGastosV2(p: {
  prendido: boolean;
  quieto: boolean;
  alCambiar: (prendido: boolean) => void;
}) {
  const { label, hint, ayuda } = FILA_DE_GASTOS;
  return (
    <FilaConInterruptor
      {...p}
      nombre={label}
      nota={hint}
      ayuda={<HelpTip text={ayuda} label={`Qué hace «${label}»`} />}
    />
  );
}
