"use client";

import type { CSSProperties, ReactNode } from "react";

import { useEnNavegador } from "@/lib/capacitor/use-en-navegador";

/** Lo que explica el «?», con el componente de ayuda de cada pantalla. */
export const AYUDA_DEL_COBRO = {
  titulo: "Cómo se cobra",
  texto: "Si tu tarjeta es en otra moneda, tu banco hace la conversión.",
};

/**
 * En qué moneda se cobra, junto a los precios de la web. En la app no pinta nada: ahí cobran
 * Apple y Google, con el precio y la moneda de su tienda.
 */
export function CobroEnDolares({
  className,
  style,
  ayuda,
}: {
  className?: string;
  style?: CSSProperties;
  /** El «?», con el componente de ayuda de la pantalla. */
  ayuda: ReactNode;
}) {
  if (!useEnNavegador()) return null;
  return (
    <p className={className} style={style}>
      Cobramos en dólares (US$). {ayuda}
    </p>
  );
}
