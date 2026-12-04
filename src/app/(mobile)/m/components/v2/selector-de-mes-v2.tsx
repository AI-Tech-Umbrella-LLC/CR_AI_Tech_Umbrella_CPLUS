"use client";

import { useRouter } from "next/navigation";

import type { SelectorDeMes } from "../../lib/flujo-resumen-v2";

/**
 * El selector de mes de la cabecera de Flujo: el `per` del mockup, con sus dos botones y el mes
 * en el medio. De cliente solo porque los botones navegan; a dónde, lo decidió el servidor.
 */
export function SelectorDeMesV2({ selector }: { selector: SelectorDeMes }) {
  const router = useRouter();
  const ir = (href: string | null) => () => {
    if (href) router.push(href);
  };

  return (
    <div className="mk-per" data-selector-de-mes>
      <button
        type="button"
        aria-label="Mes anterior"
        disabled={!selector.anterior}
        onClick={ir(selector.anterior)}
      >
        <svg className="mk-ic mk-s" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 6l-6 6 6 6" />
        </svg>
      </button>
      <b>{selector.etiqueta}</b>
      <button
        type="button"
        aria-label="Mes siguiente"
        disabled={!selector.siguiente}
        onClick={ir(selector.siguiente)}
      >
        <svg className="mk-ic mk-s" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
    </div>
  );
}
