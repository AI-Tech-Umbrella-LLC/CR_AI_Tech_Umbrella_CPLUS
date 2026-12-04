"use client";

import { useState } from "react";

/**
 * «Ocultar montos»: el botón redondo de la cabecera del mockup. Difumina las cifras grandes
 * (`.mk-app.mk-hide .mk-big`, tal como lo define la hoja del mockup) para poder abrir la app con
 * alguien al lado. Solo dura mientras la pantalla está abierta.
 */
export function OjoDeMontos() {
  const [oculto, setOculto] = useState(false);
  return (
    <button
      type="button"
      className="mk-ib"
      aria-label={oculto ? "Mostrar montos" : "Ocultar montos"}
      aria-pressed={oculto}
      onClick={(e) => {
        const marco = e.currentTarget.closest(".mk-app");
        const siguiente = !oculto;
        marco?.classList.toggle("mk-hide", siguiente);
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
