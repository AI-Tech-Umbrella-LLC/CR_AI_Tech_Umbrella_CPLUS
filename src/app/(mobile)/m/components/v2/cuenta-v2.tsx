import type { ReactNode } from "react";
import Link from "next/link";

import type { CuentaDatos } from "../../lib/cuenta-datos";
import { SECCIONES_DE_CUENTA, rutaDeSeccion, type IdDeSeccion } from "../../lib/cuenta-secciones";
import { CerrarSesionV2 } from "./cuenta-ajustes-v2";
import { PantallaV2 } from "./pantalla-v2";
import { VolverV2 } from "./volver-v2";

/** Lo que no cabe en un renglón se corta con puntos suspensivos: un nombre o un correo largos. */
const UN_RENGLON = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } as const;

function Flecha() {
  return (
    <svg className="mk-ic mk-s mk-tm" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

/**
 * Las ocho secciones de Cuenta (M6 · paso 16 · PR 5). En la entrada, con lo que tiene cada una;
 * en el escritorio, además, a la izquierda de cada sección, con la abierta marcada.
 */
export function IndiceDeCuentaV2({ abierta }: { abierta?: IdDeSeccion }) {
  return (
    <nav
      className="mk-card"
      style={{ padding: "0 16px" }}
      aria-label="Secciones de la cuenta"
      data-indice-cuenta-v2={abierta ? "lateral" : "entrada"}
    >
      <div className="mk-rows">
        {SECCIONES_DE_CUENTA.map((s) => (
          <Link
            key={s.id}
            className="mk-row"
            href={rutaDeSeccion(s.id)}
            aria-current={s.id === abierta ? "page" : undefined}
          >
            <div className="mk-t">
              <b>{s.nombre}</b>
              {abierta ? null : <span>{s.resumen}</span>}
            </div>
            <Flecha />
          </Link>
        ))}
      </div>
    </nav>
  );
}

/**
 * Cuenta de `/m` v2: quién es, su plan y las ocho secciones. Cada ajuste vive en una sola sección
 * (`/m/perfil/<sección>`); acá no hay ninguno suelto. Cerrar sesión, al pie.
 */
export function CuentaV2({ datos }: { datos: CuentaDatos }) {
  const { vm } = datos;
  return (
    <PantallaV2
      ojo="Cuenta"
      titulo="Cuenta"
      separacion={12}
      cabecera={
        <div className="mk-r" style={{ gap: 12 }}>
          <VolverV2 padre="/m" nombreDelPadre="Hoy" />
          <h1 className="mk-ey" style={{ margin: 0 }}>
            Cuenta
          </h1>
        </div>
      }
    >
      <div
        className="mk-card"
        style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
        data-cuenta-v2
      >
        <span
          className="mk-ib mk-av"
          style={{ width: 56, height: 56, fontSize: 20 }}
          aria-hidden="true"
        >
          {vm.inicial}
        </span>
        <div className="mk-col mk-gr1" style={{ gap: 3, minWidth: 0 }}>
          <b style={{ font: "600 17px var(--font-sora), Sora, sans-serif", ...UN_RENGLON }}>
            {vm.nombre}
          </b>
          <span className="mk-sub" style={UN_RENGLON}>
            {vm.plan}
          </span>
        </div>
        <span className={`mk-chip mk-${vm.chip.tono}`}>{vm.chip.texto}</span>
      </div>

      {vm.cancelacion ? <p className="mk-sub">{vm.cancelacion}</p> : null}

      <IndiceDeCuentaV2 />

      <TarjetaDeFilasV2>
        <CerrarSesionV2 />
      </TarjetaDeFilasV2>
    </PantallaV2>
  );
}

/**
 * Una sección de Cuenta: volver a Cuenta y su nombre. En el escritorio, las secciones a la
 * izquierda y el contenido a la derecha (`escritorio-v2.css`); en el teléfono, solo el contenido.
 */
export function SeccionDeCuentaV2({
  id,
  nombre,
  children,
}: {
  id: IdDeSeccion;
  nombre: string;
  children: ReactNode;
}) {
  return (
    <PantallaV2
      ojo="Cuenta"
      titulo={nombre}
      separacion={12}
      cabecera={
        <div className="mk-r" style={{ gap: 12 }}>
          <VolverV2 padre="/m/perfil" nombreDelPadre="Cuenta" />
          <h1 className="mk-ey" style={{ margin: 0 }}>
            {nombre}
          </h1>
        </div>
      }
    >
      <div className="mkc-seccion" data-seccion-cuenta-v2={id}>
        <aside className="mkc-indice">
          <IndiceDeCuentaV2 abierta={id} />
        </aside>
        <div className="mkc-contenido">{children}</div>
      </div>
    </PantallaV2>
  );
}

/** Un subtítulo dentro de una sección. */
export function SubtituloV2({ children }: { children: ReactNode }) {
  return (
    <h2 className="mk-ey" style={{ margin: "4px 0 0" }}>
      {children}
    </h2>
  );
}

/** Una tarjeta de filas, como las del mockup. */
export function TarjetaDeFilasV2({ children }: { children: ReactNode }) {
  return (
    <div className="mk-card" style={{ padding: "0 16px" }}>
      <div className="mk-rows">{children}</div>
    </div>
  );
}
