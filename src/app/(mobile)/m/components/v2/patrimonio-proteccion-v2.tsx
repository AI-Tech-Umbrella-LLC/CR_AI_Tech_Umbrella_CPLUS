import Link from "next/link";

import type { PatrimonioProteccionDatos } from "../../lib/patrimonio-proteccion-datos";
import type { FichaDeRiesgo, RiesgoId } from "../../lib/patrimonio-proteccion-v2";
import { FichaConPolizasV2 } from "./ficha-con-polizas-v2";
import { AgregarPolizaV2 } from "./agregar-poliza-v2";
import { IconoV2, PantallaV2 } from "./pantalla-v2";
import { PreguntaDeProteccionV2 } from "./pregunta-de-proteccion-v2";
import { vistasDe } from "./vistas-v2";

/** El dibujo de cada riesgo, tal cual el mockup. */
const DIBUJO: Record<RiesgoId, React.ReactNode> = {
  vida: <path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z" />,
  salud: (
    <>
      <path d="M12 5v14M5 12h14" />
      <circle cx="12" cy="12" r="9" />
    </>
  ),
  vehiculo: <path d="M5 16l1.5-6h11L19 16M3 16h18v3H3z" />,
  hogar: <path d="M3 11l9-8 9 8M5 10v10h14V10" />,
  ingresos: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="3" />
      <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
    </>
  ),
};
/** Por estado: el tono del dibujo, el de la etiqueta y el borde que marca la ficha en el mockup. */
const POR_ESTADO: Record<
  FichaDeRiesgo["estado"],
  { dibujo: string; chip: string; borde: string | undefined }
> = {
  cubierto: { dibujo: "mk-tp", chip: "mk-chip mk-pos", borde: undefined },
  parcial: { dibujo: "mk-tw", chip: "mk-chip mk-warn", borde: "inset 0 0 0 1.5px var(--c3)" },
  sin_cubrir: {
    dibujo: "mk-tn",
    chip: "mk-chip mk-neg",
    borde: "inset 0 0 0 1.5px var(--c5)",
  },
  // No tiene vehículo: el riesgo no aplica, sin marca y en el tono apagado.
  no_aplica: { dibujo: "mk-tm", chip: "mk-chip mk-neu", borde: undefined },
};

/**
 * Patrimonio · Protección de `/m` v2: el mockup `Patrimonio-Proteccion.dc.html`, con su marcado y
 * sus clases. De servidor; lo de cliente son las dos fichas que preguntan (seguro social y
 * vehículo) y «Agregar póliza», que lee el documento de una foto.
 */
export function PatrimonioProteccionV2({
  datos,
  inicial,
  hrefAgregar,
  hrefAdministrar,
}: {
  datos: PatrimonioProteccionDatos;
  /** La inicial de la persona, para el botón de cuenta. */
  inicial: string;
  /** Donde se registra una póliza nueva, con el formulario ya abierto. */
  hrefAgregar: string;
  /** Donde se editan y se borran las pólizas y se anota el pago de una prima. */
  hrefAdministrar: string;
}) {
  const { vm } = datos;
  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Patrimonio"
      etiquetaVistas="Vistas de Patrimonio"
      vistas={vistasDe("patrimonio", "proteccion")}
      derecha={
        <Link className="mk-ib mk-av" href="/m/perfil" aria-label="Cuenta y configuración">
          {inicial}
        </Link>
      }
    >
      <div className="mk-hero" data-patrimonio-proteccion-v2>
        <div className="mk-lb">Riesgos cubiertos</div>
        <div className="mk-big">
          {vm.cubiertos}{" "}
          <span className="mk-tm" style={{ fontSize: 26 }}>
            {vm.deCuantos}
          </span>
        </div>
        <div className={`mk-vd mk-${vm.veredicto.tono}`}>
          <IconoV2
            chico
            d={vm.veredicto.tono === "pos" ? "M5 12l5 5 9-10" : "M12 3l10 18H2zM12 10v5M12 18v.4"}
          />
          {vm.veredicto.texto}
        </div>
      </div>

      <div className="mk-g2" data-riesgos>
        {vm.fichas.map((f) => {
          const e = POR_ESTADO[f.estado];
          const estilo = { gap: 8, padding: 14, boxShadow: e.borde };
          const contenido = (
            <>
              <div className="mk-r mk-sp">
                <IconoV2 className={e.dibujo}>{DIBUJO[f.id]}</IconoV2>
                <span className={e.chip}>{f.chip}</span>
              </div>
              <b>{f.nombre}</b>
              <span className="mk-note">{f.nota}</span>
            </>
          );
          return f.pregunta ? (
            <PreguntaDeProteccionV2
              key={f.id}
              pregunta={f.pregunta}
              estilo={estilo}
              estado={f.estado}
            >
              {contenido}
            </PreguntaDeProteccionV2>
          ) : datos.pagables?.[f.id]?.length && datos.hoyISO ? (
            // Con pólizas que la cubren, la ficha se toca y abre su hoja para anotar una prima.
            <FichaConPolizasV2
              key={f.id}
              nombre={f.nombre}
              estilo={estilo}
              estado={f.estado}
              polizas={datos.pagables[f.id]!}
              hoyISO={datos.hoyISO}
            >
              {contenido}
            </FichaConPolizasV2>
          ) : (
            <div className="mk-k" style={estilo} key={f.id} data-riesgo={f.estado}>
              {contenido}
            </div>
          );
        })}
        <AgregarPolizaV2 hrefAgregar={hrefAgregar} />
      </div>

      <Link
        className="mk-card"
        href="/m/fondos"
        style={{ flexDirection: "row", alignItems: "center", padding: "12px 14px" }}
        data-aguante
      >
        <span className="mk-bub mk-info">
          <IconoV2 d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
        </span>
        <span className="mk-col mk-gr1" style={{ gap: 2 }}>
          <b style={{ fontSize: 14.5 }}>{vm.aguante.titulo}</b>
          <span className="mk-note">{vm.aguante.nota}</span>
        </span>
        <IconoV2 className="mk-tm" d="M9 6l6 6-6 6" />
      </Link>

      {/* Lo que el mockup no dibuja y la app ya hacía: editar y borrar una póliza. Queda a un
          toque, como píldora del mismo mockup (la prima se anota tocando la ficha del riesgo). */}
      <div className="mk-r" style={{ justifyContent: "center" }}>
        <Link className="mk-pl" href={hrefAdministrar}>
          Administrar pólizas
        </Link>
      </div>
    </PantallaV2>
  );
}
