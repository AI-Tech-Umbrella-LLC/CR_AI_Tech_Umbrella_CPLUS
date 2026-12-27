"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";

import type { RitualDeCierre } from "@/lib/cierre-ritual/engine";

import { cargarRitualDeCierre, terminarRitualDeCierre } from "../../lib/cierre-del-mes-acciones";
import { EsqueletoV2 } from "../sistema/esqueleto-v2";
import { HojaV2 } from "./hoja-v2";
import { IconoV2 } from "./pantalla-v2";

/** El botón de cada paso dice qué viene; el último cierra. */
const BOTONES = ["Ver tus logros", "Ver el aprendizaje", "Ver lo que sigue", "Listo"] as const;
const PASOS = BOTONES.length;
/** El alto del cuerpo no cambia entre pasos: el botón queda siempre bajo el mismo dedo. */
const ALTO_DEL_CUERPO = 316;

type Estado = "cargando" | "error" | RitualDeCierre;

/**
 * La hoja «Cerrá tu mes»: cuatro pasos, uno por pantalla, con una sola acción principal. No escribe
 * nada en las finanzas de la persona. Cada texto llega decidido (`src/lib/cierre-ritual/engine.ts`).
 */
export function CierreDelMesHojaV2({
  abierta,
  mes,
  alCerrar,
  alTerminar,
}: {
  abierta: boolean;
  mes: string;
  alCerrar: () => void;
  /** Tocó «Listo»: cierra la hoja y lo avisa quien la abrió. */
  alTerminar: () => void;
}) {
  const [estado, setEstado] = useState<Estado>("cargando");
  const [intento, setIntento] = useState(0);
  const [paso, setPaso] = useState(0);
  const encabezado = useRef<HTMLHeadingElement>(null);
  const contenedor = useRef<HTMLDivElement>(null);
  const idDelPaso = useId();

  // La hoja llega aparte y puede montarse ya pedida: se abre un instante después de montarse, para
  // que `HojaV2` tenga dónde poner el foco.
  const [montada, setMontada] = useState(false);
  useEffect(() => setMontada(true), []);
  const visible = abierta && montada;

  // Se lee cada vez que se abre: entre una vez y otra la persona pudo resolver un pendiente.
  useEffect(() => {
    if (!abierta) return;
    let vivo = true;
    setPaso(0);
    setEstado("cargando");
    cargarRitualDeCierre().then(
      (r) => vivo && setEstado(r.ok ? r.ritual : "error"),
      () => vivo && setEstado("error"),
    );
    return () => {
      vivo = false;
    };
  }, [abierta, intento]);

  // El foco nunca se queda en algo que desapareció: mientras carga, en el cuerpo de la hoja; al
  // llegar el contenido y en cada paso, en su título, con la hoja desplazada arriba del todo.
  useEffect(() => {
    if (!visible) return;
    const hoja = contenedor.current?.closest('[role="dialog"]');
    if (hoja) hoja.scrollTop = 0;
    (estado === "cargando" ? contenedor : encabezado).current?.focus({ preventScroll: true });
  }, [visible, estado, paso]);

  const ritual = typeof estado === "string" ? null : estado;
  const completo = ritual?.tipo === "completo" ? ritual : null;
  const titulo = `Cierre de ${mes}`;

  const avanzar = () => {
    if (paso === PASOS - 1) return alTerminar();
    setPaso(paso + 1);
    // Se anota al llegar al último paso, no en «Listo»: quien sale por un pendiente también terminó.
    // Va aparte y, si falla, no le toca a la persona enterarse.
    if (paso + 1 === PASOS - 1) void terminarRitualDeCierre().catch(() => {});
  };

  let cuerpo: ReactNode;
  let botones: ReactNode;
  if (completo) {
    // Con `key`, cada paso trae un título nuevo: el lector de pantalla lo anuncia.
    cuerpo = (
      <Paso key={paso} ritual={completo} paso={paso} encabezado={encabezado} describe={idDelPaso} />
    );
    botones = (
      <button type="button" className="mk-btn" onClick={avanzar}>
        {paso === 0 && completo.logros.length === 0 ? "Seguir con el repaso" : BOTONES[paso]}
      </button>
    );
  } else if (ritual?.tipo === "pocos_datos") {
    cuerpo = (
      <>
        <h3 className="mk-h3" ref={encabezado} tabIndex={-1}>
          {ritual.encabezado}
        </h3>
        <p className="mk-sub" style={{ fontSize: 15 }}>
          {ritual.explicacion}
        </p>
      </>
    );
    botones = (
      <>
        <Link className="mk-btn" href={ritual.ruta}>
          Revisar movimientos
        </Link>
        <button type="button" className="mk-btn mk-sec" onClick={alCerrar}>
          Ahora no
        </button>
      </>
    );
  } else if (estado === "error") {
    cuerpo = (
      <>
        <h3 className="mk-h3" ref={encabezado} tabIndex={-1}>
          No pudimos armar tu cierre
        </h3>
        <p className="mk-sub" style={{ fontSize: 15 }}>
          Revisá la conexión y probá de nuevo.
        </p>
      </>
    );
    botones = (
      <button type="button" className="mk-btn" onClick={() => setIntento((n) => n + 1)}>
        Probar de nuevo
      </button>
    );
  } else {
    cuerpo = <EsqueletoV2 formas={["cifra", "linea", "fila", "fila"]} texto="Armando tu cierre…" />;
  }

  return (
    <HojaV2
      abierta={visible}
      titulo={titulo}
      alCerrar={alCerrar}
      encabezado={
        <div className="mk-r mk-gr1">
          {completo && paso > 0 ? (
            <button
              type="button"
              className="mk-ib"
              aria-label="Volver al paso anterior"
              onClick={() => setPaso(paso - 1)}
            >
              <IconoV2 d="M15 6l-6 6 6 6" />
            </button>
          ) : null}
          <div className="mk-col" style={{ gap: 2 }}>
            <h2 className="mk-h2">{titulo}</h2>
            {completo ? (
              <span className="mk-note" id={idDelPaso}>
                Paso {paso + 1} de {PASOS}
              </span>
            ) : null}
          </div>
        </div>
      }
    >
      <div
        className="mk-col"
        style={{ gap: 14, minHeight: ALTO_DEL_CUERPO, outline: "none" }}
        ref={contenedor}
        tabIndex={-1}
        data-cierre-paso={completo ? paso + 1 : undefined}
      >
        {cuerpo}
        {botones ? (
          <div className="mk-col mk-mt" style={{ gap: 10 }}>
            {botones}
          </div>
        ) : null}
      </div>
    </HojaV2>
  );
}

/** Un renglón con su texto entero: acá nada se corta con «…», baja al renglón siguiente. */
const TEXTO_ENTERO = { whiteSpace: "normal" } as const;

function Paso({
  ritual,
  paso,
  encabezado,
  describe,
}: {
  ritual: Extract<RitualDeCierre, { tipo: "completo" }>;
  paso: number;
  encabezado: RefObject<HTMLHeadingElement | null>;
  /** El id de «Paso 2 de 4», para que se lea junto al título. */
  describe: string;
}) {
  const { logros, aprendizaje, pendientes, nombreMes } = ritual;
  const titulo = [
    ritual.veredicto,
    logros.length > 0
      ? `Lo que lograste en ${nombreMes}`
      : `No encontramos avances registrados en ${nombreMes}`,
    aprendizaje.titulo,
    pendientes.length > 0
      ? `Lo que podés revisar de ${nombreMes}`
      : `No encontramos pendientes en ${nombreMes}`,
  ][paso];

  return (
    <>
      <h3
        className="mk-h3"
        ref={encabezado}
        tabIndex={-1}
        aria-describedby={describe}
        style={{ overflowWrap: "anywhere" }}
      >
        {titulo}
      </h3>

      {paso === 0 && ritual.gasto ? (
        <p className="mk-sub" style={{ fontSize: 15 }}>
          {ritual.gasto}
        </p>
      ) : null}

      {paso === 1 ? (
        logros.length > 0 ? (
          <ul role="list" className="mk-rows" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {logros.map((l) => (
              <li className="mk-row" key={l.id}>
                <span className="mk-bub">
                  <IconoV2 d="M5 12l5 5 9-10" />
                </span>
                <span className="mk-t">
                  <b style={TEXTO_ENTERO}>{l.texto}</b>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mk-sub" style={{ fontSize: 15 }}>
            Los aportes, los pagos de deudas y los sobres dentro de su límite se cuentan acá.
          </p>
        )
      ) : null}

      {paso === 2 ? (
        <>
          {aprendizaje.detalle ? (
            <p className="mk-sub" style={{ fontSize: 15 }}>
              {aprendizaje.detalle}
            </p>
          ) : null}
          <p
            className="mk-sub"
            style={{ fontSize: 15, color: "var(--text)", overflowWrap: "anywhere" }}
          >
            {aprendizaje.sugerencia}
          </p>
        </>
      ) : null}

      {paso === 3 && pendientes.length === 0 ? (
        <p className="mk-sub" style={{ fontSize: 15 }}>
          Con esto, {nombreMes} queda repasado.
        </p>
      ) : null}

      {paso === 3 && pendientes.length > 0 ? (
        <ul role="list" className="mk-rows" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {pendientes.map((p, i) => (
            <li key={p.clave}>
              <Link
                className="mk-row"
                href={p.ruta}
                style={i > 0 ? { borderTop: "1px solid var(--line)" } : undefined}
              >
                <span className="mk-t">
                  <b style={TEXTO_ENTERO}>{p.texto}</b>
                </span>
                <IconoV2 className="mk-tm" d="M9 6l6 6-6 6" />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
