import type { ReactNode } from "react";

import type { FlujoTransaccionesDatos } from "../../lib/flujo-transacciones-datos";
import { CorreoCallado } from "../correo-callado";
import { EntraronSolos } from "../entraron-solos";
import { EnlaceConCargaV2 } from "./enlace-con-carga-v2";
import { ListaDeMovimientosV2 } from "./lista-de-movimientos-v2";
import { PantallaV2 } from "./pantalla-v2";
import { SelectorDeMesV2 } from "./selector-de-mes-v2";
import { vistasDe } from "./vistas-v2";

/**
 * Flujo · Transacciones de `/m` v2: el mockup `Flujo-Transacciones.dc.html`, con su marcado y sus
 * clases. El marco es de servidor; el buscador, las píldoras y los renglones que se deslizan van
 * en `ListaDeMovimientosV2`, de cliente.
 */
export function FlujoTransaccionesV2({
  datos,
  capsula,
}: {
  datos: FlujoTransaccionesDatos;
  /** El chip «¿Por qué…?» de hoy, si toca (`capsulasEnabled`). */
  capsula?: ReactNode;
}) {
  const {
    vm,
    selector,
    moneda,
    sobres,
    porRevisar,
    solos,
    callados,
    hoyISO,
    hrefAdministrar,
    cuentas,
  } = datos;
  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Flujo"
      etiquetaVistas="Vistas de Flujo"
      vistas={vistasDe("flujo", "transacciones")}
      derecha={<SelectorDeMesV2 selector={selector} />}
      separacion={12}
    >
      <ListaDeMovimientosV2
        dias={vm.dias}
        filtros={vm.filtros}
        vacio={vm.vacio}
        moneda={moneda}
        sobres={sobres}
        cuentas={cuentas}
        porRevisar={porRevisar}
        hoyISO={hoyISO}
        trasLosPagos={
          // Estos dos tampoco están en el mockup: aparecen solo si hay algo que decir, y después de
          // los pagos por guardar, que son lo que espera a la persona.
          <>
            <CorreoCallado bancos={callados} piel="v2" />
            <EntraronSolos filas={solos} v2 />
            {capsula}
          </>
        }
      />

      {/* Lo que el mockup no dibuja y la app ya hacía: dividir un movimiento, las cuentas, las
          reglas, importar (corregirlo está en su hoja, y lo que llegó solo, arriba de la lista).
          Queda a un toque, como una píldora del mismo mockup. */}
      <div className="mk-r" data-administrar style={{ justifyContent: "center", flexWrap: "wrap" }}>
        <EnlaceConCargaV2 href={hrefAdministrar}>Administrar movimientos</EnlaceConCargaV2>
      </div>
    </PantallaV2>
  );
}
