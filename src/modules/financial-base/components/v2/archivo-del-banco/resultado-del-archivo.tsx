"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { formatDayMonthTiny, formatMoney } from "@/lib/format";
import type { Comparacion, FilaDelArchivo } from "@/modules/financial-base/engine/comparar-archivo";

import { Ayuda } from "./ayuda";
import css from "./resultado-del-archivo.module.css";
import * as textos from "./textos-del-archivo";

/** Cuántas filas se ven antes de «Ver los N». */
const A_LA_VISTA = 5;

const nombre = (f: FilaDelArchivo) => f.description || (f.kind === "ingreso" ? "Ingreso" : "Gasto");

/** El comercio, el día y el importe exacto, con su signo. */
function Datos({ fila, nota }: { fila: FilaDelArchivo; nota?: string }) {
  return (
    <>
      <span className={css.quien}>
        <span className={css.comercio}>{nombre(fila)}</span>
        <span className={css.nota}>{formatDayMonthTiny(fila.occurredOn)}</span>
        {nota ? <span className={css.nota}>{nota}</span> : null}
      </span>
      <span className={css.monto}>
        {fila.kind === "ingreso" ? "+" : "−"}
        {formatMoney(fila.amount, fila.currency, Number.isInteger(fila.amount) ? 0 : 2)}
      </span>
    </>
  );
}

type FilaDeLista = { indice: number; fila: FilaDelArchivo; nota?: string };

function Lista({
  titulo,
  filas,
  marcadas,
  alternar,
  quieta,
}: {
  titulo: string;
  filas: FilaDeLista[];
  marcadas: ReadonlySet<number>;
  alternar: (indice: number) => void;
  quieta: boolean;
}) {
  const id = useId();
  const [todas, setTodas] = useState(false);
  // «Ver los N» desaparece al tocarlo: el foco sigue en la primera fila que apareció.
  const lista = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (todas) lista.current?.querySelectorAll("input")[A_LA_VISTA]?.focus();
  }, [todas]);
  if (filas.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className={css.titulo}>
        {titulo}
      </h3>
      <ul ref={lista} className={css.lista}>
        {(todas ? filas : filas.slice(0, A_LA_VISTA)).map((f) => (
          <li key={f.indice}>
            <label className={css.fila}>
              <input
                type="checkbox"
                checked={marcadas.has(f.indice)}
                disabled={quieta}
                onChange={() => alternar(f.indice)}
              />
              <Datos fila={f.fila} nota={f.nota} />
            </label>
          </li>
        ))}
      </ul>
      {!todas && filas.length > A_LA_VISTA ? (
        <button type="button" className={css.enlace} onClick={() => setTodas(true)}>
          Ver los {filas.length}
        </button>
      ) : null}
    </section>
  );
}

/** Qué hay, qué falta y qué se va a agregar. El botón lo pone cada superficie. */
export function ResultadoDelArchivo({
  comparacion: c,
  marcadas,
  alternar,
  quieta,
  error,
  hrefPagos,
  alSalir,
}: {
  comparacion: Comparacion;
  marcadas: ReadonlySet<number>;
  alternar: (indice: number) => void;
  /** Mientras se agrega, las casillas no se mueven. */
  quieta: boolean;
  error: string | null;
  /** Dónde se guardan los pagos que esperan. */
  hrefPagos: string;
  alSalir: () => void;
}) {
  const t = textos.titulo(c);
  // El resultado reemplaza al botón de elegir el archivo, y al agregar cambia la lista: el foco
  // pasa a la cuenta nueva y no se pierde.
  const resumen = useRef<HTMLParagraphElement>(null);
  useEffect(() => resumen.current?.focus(), [c]);
  return (
    <div className={css.caja}>
      <div className={css.resumen}>
        <p ref={resumen} role="status" tabIndex={-1}>
          <span>{t.antes} </span>
          <strong>{t.cifra}</strong>
          <span>
            {" "}
            {t.despues} {textos.frase(c)}
          </span>
        </p>
        <Ayuda text={textos.AYUDA_COMPARACION} label="Cómo se compara" />
      </div>

      {c.sinEntender > 0 ? <p className={css.linea}>{textos.sinEntender(c.sinEntender)}</p> : null}

      <Lista
        titulo="Los que faltan"
        filas={c.faltantes.map((f) => ({
          ...f,
          nota: f.veces > 1 ? textos.seRepite(f.veces) : undefined,
        }))}
        marcadas={marcadas}
        alternar={alternar}
        quieta={quieta}
      />
      <Lista
        titulo="Marcalos solo si querés agregarlos"
        filas={c.porDecidir.map((f) => ({ ...f, nota: textos.RAZON[f.razon] }))}
        marcadas={marcadas}
        alternar={alternar}
        quieta={quieta}
      />

      {c.esperando > 0 ? (
        <section>
          <p className={css.linea}>{textos.esperando(c.esperando)}</p>
          <Link className={css.enlace} href={hrefPagos} onClick={alSalir}>
            Ir a guardarlos
          </Link>
          {c.puedeSer.length > 0 ? (
            <ul className={css.lista}>
              {c.puedeSer.map((p, i) => (
                <li key={i} className={css.fila}>
                  <Datos fila={p.fila} nota={textos.puedeSer(p.comercio)} />
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {c.fueraDelArchivo > 0 ? (
        <p className={css.linea}>{textos.fueraDelArchivo(c.fueraDelArchivo)}</p>
      ) : null}
      {error ? (
        <p role="alert" className={css.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
