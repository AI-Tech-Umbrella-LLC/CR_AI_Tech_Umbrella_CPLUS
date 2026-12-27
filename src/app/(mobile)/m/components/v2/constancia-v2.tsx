"use client";

import "../../constancia-v2.css";

import { useState } from "react";

import type { ConstanciaV2 } from "../../lib/constancia-v2";
import { HojaV2 } from "./hoja-v2";

/** Como el calendario de gastos de la app: la semana empieza en lunes. */
const SEMANA = ["L", "M", "X", "J", "V", "S", "D"];

/**
 * La constancia en Hoy: un chip con los días seguidos y, al tocarlo, la hoja con el mes en puntos.
 * No calcula ni guarda nada: cuando se registra un movimiento o se toca «Hoy no gasté», el servidor
 * repinta Hoy y el chip llega con el día sumado.
 */
export function ChipDeConstanciaV2({ vm }: { vm: ConstanciaV2 }) {
  const [abierta, setAbierta] = useState(false);
  const [ayuda, setAyuda] = useState(false);
  // El mes recién se arma con el primer toque: cerrada, la hoja sigue en el documento.
  const [vista, setVista] = useState(false);

  return (
    <>
      <button
        type="button"
        className={vm.chip.numero ? "mk-pl mkv-constancia" : "mk-ib"}
        aria-label={vm.chip.etiqueta}
        aria-haspopup="dialog"
        data-constancia
        onClick={() => {
          setVista(true);
          setAbierta(true);
        }}
      >
        {/* Círculo con visto, de Lucide (`circle-check`): el mismo punto lleno del mes. */}
        <svg className={vm.chip.numero ? "mk-ic mk-s" : "mk-ic"} viewBox="0 0 24 24" aria-hidden>
          <circle cx="12" cy="12" r="10" />
          <path d="M9 12l2 2 4-4" />
        </svg>
        {vm.chip.numero ? (
          <span>
            {vm.chip.numero}
            {vm.chip.unidad ? (
              <span className="mkv-constancia-unidad"> {vm.chip.unidad}</span>
            ) : null}
          </span>
        ) : null}
      </button>

      <HojaV2
        abierta={abierta}
        titulo="Tu constancia"
        // Con la explicación abierta encima, Escape cierra esa y no las dos.
        alCerrar={() => (ayuda ? setAyuda(false) : setAbierta(false))}
      >
        {vista ? <Mes vm={vm} alPedirAyuda={() => setAyuda(true)} /> : null}
      </HojaV2>

      {vista ? (
        <HojaV2 abierta={ayuda} titulo="Cómo se cuenta" alCerrar={() => setAyuda(false)}>
          <p className="mk-sub">{vm.ayuda}</p>
        </HojaV2>
      ) : null}
    </>
  );
}

function Mes({ vm, alPedirAyuda }: { vm: ConstanciaV2; alPedirAyuda: () => void }) {
  return (
    <>
      <div className="mk-col">
        <div className="mk-r">
          <p className="mk-h2">{vm.titular}</p>
          <button
            type="button"
            className="mkv-ayuda"
            aria-label="Cómo se cuenta"
            aria-haspopup="dialog"
            onClick={alPedirAyuda}
          >
            <svg className="mk-ic mk-s mk-tm" viewBox="0 0 24 24" aria-hidden>
              <circle cx="12" cy="12" r="9" />
              <path d="M9.5 9.3a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17v.4" />
            </svg>
          </button>
        </div>
        {vm.hoy ? <p className="mk-sub">{vm.hoy}</p> : null}
      </div>

      <div className="mkv-mes">
        <h3 className="mk-lb">{vm.mes}</h3>
        <div className="mkv-mes-semana" aria-hidden="true">
          {SEMANA.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <ol className="mkv-mes-dias">
          {vm.dias.map((d, i) => (
            <li
              key={d.dia}
              data-dia={d.estado}
              data-hoy={d.esHoy || undefined}
              style={i === 0 ? { gridColumnStart: vm.vaciosAntes + 1 } : undefined}
            >
              <span aria-hidden="true">{d.dia}</span>
              <span className="sr-only">{d.etiqueta}</span>
            </li>
          ))}
        </ol>
        <div className="mkv-mes-leyenda mk-note" aria-hidden="true">
          {vm.leyenda.map((l) => (
            <span key={l.estado}>
              <i data-dia={l.estado} data-hoy={l.estado === "pendiente" || undefined} />
              {l.texto}
            </span>
          ))}
        </div>
      </div>

      {vm.comodines ? <p className="mk-sub">{vm.comodines}</p> : null}
    </>
  );
}
