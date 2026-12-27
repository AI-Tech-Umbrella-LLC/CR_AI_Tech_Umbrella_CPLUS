"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import type { LecturaDeTarjeta, SemanaCual, TuSemanaV2 } from "../../lib/tu-semana-v2";
import "../../tu-semana-v2.css";
import { EsqueletoV2 } from "../sistema/esqueleto-v2";
import { AyudaV2 } from "./ayuda-v2";
import { HojaV2 } from "./hoja-v2";

const CLASE_DE_TONO = {
  pos: "mk-pos",
  neg: "mk-neg",
  aviso: "mk-warn",
  neutro: "mk-info",
} as const;

const SEMANAS: { id: SemanaCual; texto: string }[] = [
  { id: "pasada", texto: "Semana pasada" },
  { id: "enCurso", texto: "Esta semana" },
];

/** Una tarjeta de la hoja: su pregunta, su «?» y lo que se lee. */
function Tarjeta({
  nombre,
  titulo,
  ayuda,
  children,
}: {
  nombre: string;
  titulo: string;
  ayuda?: { titulo: string; texto: string };
  children: ReactNode;
}) {
  return (
    <section className="mk-card" style={{ gap: 10 }} data-tarjeta={nombre}>
      <div className="mk-lb">
        <h3 className="mk-lb" style={{ margin: 0 }}>
          {titulo}
        </h3>
        {ayuda ? <AyudaV2 titulo={ayuda.titulo}>{ayuda.texto}</AyudaV2> : null}
      </div>
      {children}
    </section>
  );
}

function anuncioDe(vm: TuSemanaV2, cual: SemanaCual): string {
  const s = vm.semanas[cual];
  return `Semana del ${s.rango}. ${s.gastado ? `Gastaste ${s.gastado}. ` : ""}${s.ritmo.veredicto}.`;
}

function Lectura({ de }: { de: LecturaDeTarjeta }) {
  return (
    <div className="mk-col" style={{ gap: 4 }}>
      <b className="mk-h2">{de.titulo}</b>
      <span className="mk-sub">{de.texto}</span>
    </div>
  );
}

function Semana({ vm, cual }: { vm: TuSemanaV2; cual: SemanaCual }) {
  const s = vm.semanas[cual];
  return (
    <>
      <div className="mk-r mk-sp" style={{ flexWrap: "wrap" }} data-rango>
        <span className="mk-sub">{s.rango}</span>
        {s.gastado ? (
          <span className="mk-sub">
            Gastaste{" "}
            <span className="mk-num" style={{ color: "var(--text)" }}>
              {s.gastado}
            </span>
          </span>
        ) : null}
      </div>

      <Tarjeta
        nombre="ritmo"
        titulo="El ritmo del mes"
        ayuda={{
          titulo: "Cómo se mide el ritmo",
          texto:
            "Comparamos lo que llevás gastado con lo que tu presupuesto preveía para ese día del mes. Lo que ya está comprometido, como una cuota, no cuenta como gasto de más.",
        }}
      >
        <span className={`mk-vd ${CLASE_DE_TONO[s.ritmo.tono]}`}>{s.ritmo.veredicto}</span>
        {s.ritmo.cuando || s.ritmo.detalle ? (
          <span className="mk-sub">
            {[s.ritmo.cuando, s.ritmo.detalle].filter(Boolean).join(". ")}
          </span>
        ) : null}
      </Tarjeta>

      {s.vacia ? (
        <section className="mk-card" data-tarjeta="vacia">
          <Lectura de={s.vacia} />
        </section>
      ) : null}
      {s.sobre ? (
        <Tarjeta
          nombre="sobre"
          titulo="El sobre que mejor se portó"
          ayuda={{
            titulo: "Cómo se elige el sobre",
            texto:
              "Repartimos el presupuesto de cada sobre entre los días del mes. Acá va el que más por debajo de su parte quedó, entre los que usaste en la semana. No contamos los muy pequeños ni los que ya pasaron su presupuesto del mes.",
          }}
        >
          <Lectura de={s.sobre} />
        </Tarjeta>
      ) : null}
      {s.inusual ? (
        <Tarjeta
          nombre="inusual"
          titulo="Lo inusual"
          ayuda={{
            titulo: "Qué es inusual",
            texto:
              "Un gasto bastante más alto que los que solés hacer en ese sobre, o un sobre que va por encima de su promedio de los tres meses anteriores. Puede ser algo previsto.",
          }}
        >
          <Lectura de={s.inusual} />
        </Tarjeta>
      ) : null}
    </>
  );
}

/**
 * La hoja «Tu semana»: cuatro lecturas de la semana pasada, o de la que está en curso. Pide sus
 * datos cada vez que se abre, para contar también lo que se acaba de registrar.
 */
export function TuSemanaHojaV2({
  abierta: pedida,
  vez,
  alCerrar,
}: {
  abierta: boolean;
  /** Cuántas veces se abrió: cada apertura vuelve a pedir los datos. */
  vez: number;
  alCerrar: () => void;
}) {
  // Se monta cerrada y se abre enseguida: así sube con su animación y toma el foco.
  const [montada, setMontada] = useState(false);
  const [cual, setCual] = useState<SemanaCual>("pasada");
  const [vm, setVm] = useState<TuSemanaV2 | null>(null);
  const [huboFallo, setHuboFallo] = useState(false);
  const [intento, setIntento] = useState(0);
  const abierta = montada && pedida;

  useEffect(() => {
    const id = requestAnimationFrame(() => setMontada(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const corte = new AbortController();
    setHuboFallo(false);
    fetch("/api/tu-semana", { signal: corte.signal, cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<TuSemanaV2>) : Promise.reject(new Error("fallo"))))
      .then(setVm)
      .catch(() => {
        if (corte.signal.aborted) return;
        setVm(null);
        setHuboFallo(true);
      });
    return () => corte.abort();
  }, [vez, intento]);

  // Con la explicación de un «?» encima, Escape cierra esa hoja y no las dos.
  const cerrar = useCallback(() => {
    if (document.querySelectorAll('[data-hoja-v2="abierta"]').length > 1) return;
    alCerrar();
  }, [alCerrar]);

  return (
    <HojaV2 abierta={abierta} titulo="Tu semana" alCerrar={cerrar}>
      {/* Fijo desde el principio: así el lector de pantalla anuncia que cargó y cada cambio de semana. */}
      <span className="mks-oculto" role="status" data-anuncio>
        {vm && !huboFallo ? (vm.nueva?.titulo ?? anuncioDe(vm, cual)) : null}
      </span>
      {huboFallo ? (
        <div className="mk-card" role="alert">
          <span className="mk-sub">
            No pudimos cargar tu semana. Revisá la conexión y probá de nuevo.
          </span>
          <button
            type="button"
            className="mk-btn"
            onClick={(e) => {
              // El botón se va al recargar: el foco se queda en la hoja.
              e.currentTarget
                .closest<HTMLElement>('[role="dialog"]')
                ?.focus({ preventScroll: true });
              setIntento((n) => n + 1);
            }}
          >
            Volver a cargar
          </button>
        </div>
      ) : !vm ? (
        <EsqueletoV2 formas={["linea", "tarjeta", "tarjeta"]} texto="Cargando tu semana…" />
      ) : vm.nueva ? (
        <section className="mk-card" data-tarjeta="nueva">
          <Lectura de={vm.nueva} />
          <Link className="mk-btn" href="/m/gastos">
            Ir a Gastos
          </Link>
        </section>
      ) : (
        <>
          <div className="mk-r" role="group" aria-label="Qué semana ver">
            {SEMANAS.map((s) => (
              <button
                type="button"
                key={s.id}
                className={s.id === cual ? "mk-pl mk-on" : "mk-pl"}
                aria-pressed={s.id === cual}
                onClick={() => setCual(s.id)}
              >
                {s.texto}
              </button>
            ))}
          </div>
          <Semana vm={vm} cual={cual} />
          <Tarjeta nombre="accion" titulo="Una acción para ahora">
            <Lectura de={{ titulo: vm.accion.titulo, texto: vm.accion.por }} />
            {vm.accion.ganancia ? <span className="mk-vd mk-pos">{vm.accion.ganancia}</span> : null}
            {vm.accion.href ? (
              <Link className="mk-btn" href={vm.accion.href}>
                Ver la acción
              </Link>
            ) : null}
          </Tarjeta>
        </>
      )}
    </HojaV2>
  );
}
