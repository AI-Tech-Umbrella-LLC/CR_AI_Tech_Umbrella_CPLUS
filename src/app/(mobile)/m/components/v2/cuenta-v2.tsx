import Link from "next/link";

import { androidAvisosEnabled } from "@/lib/flags";

import { NOMBRE } from "../../lib/avisos-de-pago";
import type { CuentaDatos } from "../../lib/cuenta-datos";
import { PlanYFacturacionV2 } from "../ver-planes-navegador";
import { DatosDeCuentaV2, PreferenciasDeCuentaV2, SeguridadDeCuentaV2 } from "./cuenta-ajustes-v2";
import { PantallaV2 } from "./pantalla-v2";
import { SoloConAvisosAndroid } from "./solo-con-avisos-android";

/** Lo que no cabe en un renglón se corta con puntos suspensivos: un nombre o un correo largos. */
const UN_RENGLON = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } as const;

/**
 * Cuenta de `/m` v2: el mockup `Cuenta.dc.html`, con su marcado y sus clases. De servidor: lo
 * que se toca (las elecciones y los interruptores) son los tres bloques de `cuenta-ajustes-v2`.
 */
export function CuentaV2({
  datos,
  pagaPorLaWeb,
}: {
  datos: CuentaDatos;
  /** No paga en la tienda ni hereda el plan: en un navegador ve «Plan y facturación». */
  pagaPorLaWeb: boolean;
}) {
  const { vm } = datos;
  return (
    <PantallaV2
      ojo="Cuenta"
      titulo="Cuenta"
      separacion={12}
      cabecera={
        <div className="mk-r" style={{ gap: 12 }}>
          <Link className="mk-ib" href="/m" aria-label="Volver a Hoy">
            <svg className="mk-ic" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </Link>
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

      {pagaPorLaWeb ? <PlanYFacturacionV2 /> : null}

      <h2 className="mk-ey" style={{ margin: "4px 0 0" }}>
        Preferencias
      </h2>
      <div className="mk-card" style={{ padding: "0 16px" }}>
        <PreferenciasDeCuentaV2 moneda={datos.moneda} />
      </div>

      <h2 className="mk-ey" style={{ margin: "4px 0 0" }}>
        Seguridad
      </h2>
      <div className="mk-card" style={{ padding: "0 16px" }}>
        <SeguridadDeCuentaV2 avisos={datos.avisos} />
      </div>

      {/* Solo en la app de Android con el plugin y la bandera; en el resto no pinta nada. */}
      {androidAvisosEnabled() ? (
        <SoloConAvisosAndroid>
          <div className="mk-card" style={{ padding: "0 16px" }}>
            <Link className="mk-row" href="/m/perfil/avisos-de-pago">
              <div className="mk-t">
                <b>{NOMBRE}</b>
              </div>
              <svg className="mk-ic mk-s mk-tm" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </Link>
          </div>
        </SoloConAvisosAndroid>
      ) : null}

      {/* La tarjeta de invitación y la lista de referidos viven en la pantalla de siempre: esta
          fila las deja a un toque en vez de dos (Cuenta → Más opciones). */}
      <div className="mk-card" style={{ padding: "0 16px" }}>
        <Link className="mk-row" href="/m/perfil?administrar=1#invitar">
          <div className="mk-t">
            <b>Invitar y referidos</b>
          </div>
          <svg className="mk-ic mk-s mk-tm" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </Link>
      </div>

      <div className="mk-card" style={{ padding: "0 16px" }}>
        <DatosDeCuentaV2 />
      </div>

      {/* Lo que el mockup no dibuja y la app ya hacía: el perfil financiero, la suscripción, el
          hogar, los correos del banco, la contraseña, la zona horaria y borrar la cuenta. Queda a
          un toque, como píldora del mismo mockup. */}
      <div className="mk-r" style={{ justifyContent: "center" }}>
        <Link className="mk-pl" href="/m/perfil?administrar=1">
          Más opciones de la cuenta
        </Link>
      </div>
    </PantallaV2>
  );
}
