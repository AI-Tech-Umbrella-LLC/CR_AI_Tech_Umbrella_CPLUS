"use client";

import "../../sistema-v2.css";

import { listaDeAtajos } from "../../lib/atajos-v2";
import { HojaV2 } from "../v2/hoja-v2";

/**
 * La lista de atajos de teclado (doc 22, PR 4). La abre «?» o la paleta. Es solo una lista: cada
 * atajo tiene su botón a la vista, así que nadie necesita aprenderlos para usar la app.
 */
export function AtajosHojaV2({
  abierta,
  alCerrar,
  mac,
}: {
  abierta: boolean;
  alCerrar: () => void;
  mac: boolean;
}) {
  return (
    <HojaV2 abierta={abierta} titulo="Atajos de teclado" alCerrar={alCerrar}>
      <dl className="mks-atajos" data-atajos-v2>
        {listaDeAtajos(mac).map((a) => (
          <div className="mks-atajos-fila" key={a.accion}>
            <dt className="mks-atajos-teclas">
              {a.teclas.map((t) => (
                <kbd key={t}>{t}</kbd>
              ))}
            </dt>
            <dd>{a.accion}</dd>
          </div>
        ))}
      </dl>
    </HojaV2>
  );
}
