"use client";

import { useEffect, useState } from "react";

import { ATRIBUTO, PREFERENCIA } from "../../lib/cuenta-v2";

/**
 * «Ocultar montos»: el botón redondo de la cabecera del mockup. Difumina las cifras grandes
 * (`.mk-app.mk-hide .mk-big`, tal como lo define la hoja del mockup) para poder abrir la app con
 * alguien al lado.
 *
 * Quien pidió en Cuenta «Ocultar montos al abrir» llega con las cifras ya difuminadas —las oculta
 * el guion de arranque, antes de pintar— y este botón es el que las muestra. Una vez que eligió
 * verlas, quedan a la vista hasta que cierre la app.
 */
export function OjoDeMontos() {
  const [oculto, setOculto] = useState(false);

  // Lo que el guion de arranque ya dejó puesto en `<html>`.
  useEffect(() => {
    setOculto(document.documentElement.hasAttribute(ATRIBUTO.montosOcultos));
  }, []);

  return (
    <button
      type="button"
      className="mk-ib"
      aria-label={oculto ? "Mostrar montos" : "Ocultar montos"}
      aria-pressed={oculto}
      data-ojo-de-montos
      onClick={(e) => {
        const marco = e.currentTarget.closest(".mk-app");
        const siguiente = !oculto;
        marco?.classList.toggle("mk-hide", siguiente);
        // Lo que se elige con el ojo manda sobre «al abrir»: quien eligió verlos los sigue viendo
        // hasta que cierre la app; quien los volvió a ocultar, no.
        document.documentElement.removeAttribute(ATRIBUTO.montosOcultos);
        try {
          if (siguiente) sessionStorage.removeItem(PREFERENCIA.montosALaVista);
          else sessionStorage.setItem(PREFERENCIA.montosALaVista, "1");
        } catch {
          /* sin almacenamiento: vale para esta pantalla */
        }
        setOculto(siguiente);
      }}
    >
      <svg className="mk-ic" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    </button>
  );
}
