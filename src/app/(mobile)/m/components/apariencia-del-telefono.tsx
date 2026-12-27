"use client";

import { useLayoutEffect } from "react";

import { seguirAlTelefono } from "../lib/apariencia";

/**
 * Con la preferencia en «Sistema», la app cambia con el teléfono en cualquier pantalla y sin
 * reabrirla. Montado una sola vez, en el layout de `/m`: el único oyente del modo del teléfono.
 */
export function AparienciaDelTelefono() {
  // Antes de pintar: quien llega a `/m` desde una página web, que arranca en claro, no ve el salto.
  useLayoutEffect(() => seguirAlTelefono(), []);
  return null;
}
