"use client";

import { createContext, useContext } from "react";

/**
 * ¿La navegación de `/m` marca con candado lo que requiere Crecimiento? Lo decide el layout de
 * `(app)`, que ya lee el plan efectivo: la barra de pestañas y el menú son de cliente y no pueden
 * preguntarlo.
 *
 * Es SOLO el dibujo del candado. Quien bloquea es cada página, con `tieneCrecimiento()`. Por eso
 * el valor por defecto es «sin candado»: fuera del provider, o si no se pudo leer el plan, no se
 * marca nada en vez de mostrarle un candado a quien sí paga.
 */
const CrecimientoBloqueadoContext = createContext(false);

export function CrecimientoBloqueadoProvider({
  value,
  children,
}: {
  value: boolean;
  children: React.ReactNode;
}) {
  return (
    <CrecimientoBloqueadoContext.Provider value={value}>
      {children}
    </CrecimientoBloqueadoContext.Provider>
  );
}

export function useCrecimientoBloqueado(): boolean {
  return useContext(CrecimientoBloqueadoContext);
}
