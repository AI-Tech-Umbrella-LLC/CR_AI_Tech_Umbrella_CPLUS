"use client";

import {
  comercioDe,
  detalleDe,
  montoDe,
  QUE_SON,
  useDeshacerSolo,
} from "@/modules/financial-base/components/v2/use-deshacer-solo";
import type { RegistradoSolo } from "@/modules/financial-base/services/registro-solo-service";

import { useAvisoV2 } from "./hoja-v2";

/**
 * «Entraron solos» en Flujo · Transacciones: las compras que el correo del banco registró sin pasar
 * por «Por revisar», plegadas y con «Deshacer». El mockup no la dibuja: usa su tarjeta, sus
 * renglones y sus píldoras. Sin filas no dibuja nada.
 */
export function EntraronSolosV2({ filas }: { filas: RegistradoSolo[] }) {
  const [aviso, avisar] = useAvisoV2();
  const { visibles, titulo, deshacer, ocupado, deshaciendo } = useDeshacerSolo(filas, avisar);

  return (
    <>
      {visibles.length > 0 ? (
        <details className="mk-card mkv-plegable" data-entraron-solos>
          <summary ref={titulo}>
            Entraron solos ({visibles.length})
            <svg className="mk-ic mk-s" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </summary>
          <span className="mk-note">{QUE_SON}</span>
          <ul className="mk-rows">
            {visibles.map((f) => (
              <li className="mk-row" key={f.id}>
                <span className="mk-t">
                  <b>{comercioDe(f)}</b>
                  <span>{detalleDe(f)}</span>
                </span>
                <span className="mk-a">
                  {montoDe(f)}
                  <button
                    type="button"
                    className="mk-pl"
                    aria-label={`Deshacer ${comercioDe(f)}, ${montoDe(f)}`}
                    // El texto no cambia mientras deshace: más ancho, hacía saltar la tarjeta.
                    aria-busy={deshaciendo(f)}
                    disabled={ocupado}
                    onClick={() => deshacer(f.id)}
                  >
                    Deshacer
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {aviso}
    </>
  );
}
