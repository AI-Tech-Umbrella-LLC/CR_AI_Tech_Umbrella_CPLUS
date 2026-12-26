import Link from "next/link";

import type { FlujoTransaccionesDatos } from "../../lib/flujo-transacciones-datos";
import { CorreoCallado } from "../correo-callado";
import { EntraronSolos } from "../entraron-solos";
import { ListaDeMovimientosV2 } from "./lista-de-movimientos-v2";
import { PantallaV2 } from "./pantalla-v2";
import { SelectorDeMesV2 } from "./selector-de-mes-v2";
import { vistasDe } from "./vistas-v2";

/**
 * Flujo · Transacciones de `/m` v2: el mockup `Flujo-Transacciones.dc.html`, con su marcado y sus
 * clases. El marco es de servidor; el buscador, las píldoras y los renglones que se deslizan van
 * en `ListaDeMovimientosV2`, de cliente.
 */
export function FlujoTransaccionesV2({ datos }: { datos: FlujoTransaccionesDatos }) {
  const { vm, selector, moneda, sobres, porRevisar, solos, callados, hrefAdministrar, cuentas } =
    datos;
  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Flujo"
      etiquetaVistas="Vistas de Flujo"
      vistas={vistasDe("flujo", "transacciones")}
      derecha={<SelectorDeMesV2 selector={selector} />}
      separacion={12}
    >
      {/* Estos dos tampoco están en el mockup: aparecen solo si hay algo que decir. */}
      <CorreoCallado bancos={callados} piel="v2" />
      <EntraronSolos filas={solos} v2 />

      <ListaDeMovimientosV2
        dias={vm.dias}
        filtros={vm.filtros}
        vacio={vm.vacio}
        moneda={moneda}
        sobres={sobres}
        cuentas={cuentas}
      />

      {/* Lo que el mockup no dibuja y la app ya hacía: confirmar lo que llegó por correo, dividir un
          movimiento, las cuentas, las reglas, importar (corregirlo está en su hoja). Queda a un toque, como píldoras
          del mismo mockup. */}
      <div className="mk-r" data-administrar style={{ justifyContent: "center", flexWrap: "wrap" }}>
        {porRevisar > 0 ? (
          <Link className="mk-pl" href={hrefAdministrar}>
            Por revisar · {porRevisar}
          </Link>
        ) : null}
        <Link className="mk-pl" href={hrefAdministrar}>
          Administrar movimientos
        </Link>
      </div>
    </PantallaV2>
  );
}
