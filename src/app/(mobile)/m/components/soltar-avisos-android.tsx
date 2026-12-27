"use client";

import { useEffect } from "react";

import { capacitorAvisosAndroid } from "@/lib/capacitor/native";

/**
 * Al salir de la cuenta, la app de Android deja de leer notificaciones y borra su llave, lo que
 * esperaba salir y la lista de apps. Lo monta `/m/login` cuando se llega con `?salida=1`: ahí terminan
 * cerrar sesión, salir desde el candado y borrar la cuenta. No se borra por llegar sin sesión y nada
 * más, porque una caída del servidor también trae hasta acá. No pinta nada.
 */
export function SoltarAvisosAndroid() {
  useEffect(() => {
    capacitorAvisosAndroid()
      ?.apagar()
      .catch(() => {});
  }, []);
  return null;
}
