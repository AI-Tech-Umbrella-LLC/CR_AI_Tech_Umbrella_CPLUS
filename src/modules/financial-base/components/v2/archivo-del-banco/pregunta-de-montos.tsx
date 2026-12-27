"use client";

import { useEffect, useId, useRef } from "react";

import type { PreguntaDeMontos as Pregunta } from "@/modules/financial-base/engine/csv-parse";

import { Ayuda } from "./ayuda";
import { DatosDeLaFila } from "./datos-de-la-fila";
import css from "./resultado-del-archivo.module.css";
import * as textos from "./textos-del-archivo";
import type { QueSonLosMontos } from "./use-archivo-del-banco";

/** Antes de comparar, si el archivo no dice si el dinero salió o entró. El botón lo pone cada
 *  superficie. */
export function PreguntaDeMontos({
  pregunta,
  respuesta,
  contestar,
  quieta,
  error,
}: {
  pregunta: Pregunta;
  respuesta: QueSonLosMontos | null;
  contestar: (r: QueSonLosMontos) => void;
  /** Mientras se compara, las opciones no se mueven. */
  quieta: boolean;
  error: string | null;
}) {
  const id = useId();
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus(), []);
  return (
    <div className={css.caja}>
      <div className={css.resumen}>
        <h3 ref={titulo} id={id} tabIndex={-1} className={css.pregunta}>
          {textos.PREGUNTA}
        </h3>
        <Ayuda text={textos.POR_QUE_PREGUNTAMOS} label="Por qué lo preguntamos" />
      </div>
      <div>
        <p className={css.linea}>Por ejemplo:</p>
        <div className={css.fila}>
          <DatosDeLaFila fila={{ ...pregunta.ejemplo, kind: null }} />
        </div>
      </div>
      <div role="radiogroup" aria-labelledby={id} className={css.lista}>
        {textos.OPCIONES.map((o) => (
          <label key={o.valor} className={css.fila}>
            <input
              type="radio"
              name={id}
              checked={respuesta === o.valor}
              disabled={quieta}
              onChange={() => contestar(o.valor)}
            />
            <span className={css.quien}>
              <span className={css.comercio}>{o.texto}</span>
              {pregunta.deTarjeta && o.valor === "gasto" ? (
                <span className={css.nota}>{textos.PARECE_DE_TARJETA}</span>
              ) : null}
            </span>
          </label>
        ))}
      </div>
      {error ? (
        <p role="alert" className={css.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
