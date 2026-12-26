"use client";

import { useEffect, useState } from "react";

import { isCapacitor } from "@/lib/capacitor/native";

/**
 * ¿Se abrió en un navegador, y no dentro de la app? La app es un WebView de esta misma web, así
 * que solo se sabe en el cliente. Arranca en `false`: ni el HTML del servidor ni el primer render
 * llevan lo que es solo de la web (Apple 3.1.1), y dentro de la app nunca aparece.
 */
export function useEnNavegador(): boolean {
  const [enNavegador, setEnNavegador] = useState(false);
  useEffect(() => setEnNavegador(!isCapacitor()), []);
  return enNavegador;
}
