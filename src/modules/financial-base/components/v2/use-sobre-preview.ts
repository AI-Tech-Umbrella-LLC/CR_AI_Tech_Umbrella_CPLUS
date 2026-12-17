"use client";

import { useEffect, useRef, useState } from "react";
import { previewSobreAction } from "@/modules/financial-base/api/v2-actions";
import type { SobreRemaining } from "@/modules/financial-base/engine/sobre-remaining-copy";

/**
 * Vista previa del sobre ANTES de guardar un gasto: cómo quedaría si se registra este monto.
 * Espera a que se deje de teclear (350 ms) y descarta la respuesta si el formulario cambió
 * mientras tanto. Nunca bloquea el guardado: sin respuesta, no hay vista previa.
 *
 * `activo` en false (no es un gasto, falta el sobre o el monto, se está editando un gasto ya
 * guardado —que ya cuenta en el sobre—) la apaga y la limpia.
 */
export function useSobrePreview(args: {
  activo: boolean;
  categoryId: string | null | undefined;
  occurredOn: string;
  amount: number;
  currency: string;
}): SobreRemaining | null {
  const { activo, categoryId, occurredOn, amount, currency } = args;
  const [vista, setVista] = useState<SobreRemaining | null>(null);
  const pedidos = useRef(0);
  const pide = activo && Boolean(categoryId) && Number.isFinite(amount) && amount > 0;

  useEffect(() => {
    const pedido = ++pedidos.current;
    if (!pide || !categoryId) {
      setVista(null);
      return;
    }
    const t = setTimeout(() => {
      previewSobreAction({ categoryId, occurredOn, amount, currency })
        .then((s) => {
          if (pedido === pedidos.current) setVista(s);
        })
        .catch(() => {
          if (pedido === pedidos.current) setVista(null);
        });
    }, 350);
    return () => clearTimeout(t);
  }, [pide, categoryId, occurredOn, amount, currency]);

  return pide ? vista : null;
}
