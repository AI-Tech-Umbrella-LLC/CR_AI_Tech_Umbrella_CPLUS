import Link from "next/link";

import type { Action } from "@/modules/actions/types";

import "../../mockup-v2.css";
import "../../mockup-v2-vivo.css";
import "../../tokens-semanticos-v2.css";
import "../../direccion-c-v2.css";
import "../../estados-v2.css";
import "../../movimiento-v2.css";

import { detalleDeAccion } from "../../lib/hoy-acciones-v2";
import { AccionV2Botones } from "./accion-v2-botones";
import { IconoV2 } from "./pantalla-v2";

/**
 * «Hoy · Acción»: la página que el mockup empuja desde la derecha al tocar una acción
 * (`Movimiento.dc.html`, bloque `pg`). Mismo marcado: volver + ojo, título, el porqué, una tarjeta
 * con lo que cambia, el botón principal y «Ahora no».
 *
 * El botón principal lleva a la pantalla donde la acción se hace; lo que registra la decisión
 * (hecha, pospuesta, descartada) son los botones de cliente.
 */
export function AccionV2({ action }: { action: Action }) {
  const vm = detalleDeAccion(action);

  return (
    <div className="mk-ph mk-app" data-pantalla-v2 data-accion-v2>
      <main className="mk-sc" style={{ gap: 16 }}>
        <div className="mk-r">
          <Link className="mk-ib" href="/m/mis-acciones" aria-label="Volver a Acciones">
            <IconoV2 d="M15 6l-6 6 6 6" />
          </Link>
          <span className="mk-ey">Hoy · Acción</span>
        </div>
        <h1 className="mk-h3">{vm.titulo}</h1>
        <p className="mk-sub">{vm.por}</p>
        <div className="mk-card">
          {vm.filas.map((f) => (
            <div className="mk-col" key={f.etiqueta}>
              <b>{f.etiqueta}</b>
              <span className="mk-note">{f.dato}</span>
            </div>
          ))}
          <p className="mk-note">{vm.nota}</p>
        </div>
        <AccionV2Botones
          clave={vm.clave}
          impacto={action.impact}
          insightId={action.relatedInsightId}
          paso={vm.paso}
          href={vm.href}
        />
      </main>
    </div>
  );
}
