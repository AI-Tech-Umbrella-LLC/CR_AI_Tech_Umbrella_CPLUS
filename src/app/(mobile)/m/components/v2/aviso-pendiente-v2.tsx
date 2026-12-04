"use client";

import { useEffect } from "react";

import { useAvisoV2 } from "./hoja-v2";

/** Dónde espera, por lo que dura la navegación, lo que hay que avisar en la pantalla siguiente. */
const CLAVE = "ca.aviso-pendiente";

/**
 * Deja dicho lo que la pantalla SIGUIENTE tiene que avisar. El aviso del mockup (`toast`) vive en
 * la pantalla que lo muestra; cuando lo que se hizo termina llevando a otra —decidir sobre una
 * acción vuelve a la lista—, el aviso se deja acá y lo muestra la que llega.
 */
export function dejarAviso(texto: string): void {
  try {
    sessionStorage.setItem(CLAVE, texto);
  } catch {
    /* sin almacenamiento no hay aviso; lo hecho quedó hecho igual */
  }
}

/** Muestra, una sola vez, el aviso que dejó la pantalla anterior. */
export function AvisoPendienteV2() {
  const [aviso, avisar] = useAvisoV2();
  useEffect(() => {
    let texto: string | null = null;
    try {
      texto = sessionStorage.getItem(CLAVE);
      if (texto) sessionStorage.removeItem(CLAVE);
    } catch {
      /* sin almacenamiento: nada que avisar */
    }
    if (texto) avisar(texto);
  }, [avisar]);
  return aviso;
}
