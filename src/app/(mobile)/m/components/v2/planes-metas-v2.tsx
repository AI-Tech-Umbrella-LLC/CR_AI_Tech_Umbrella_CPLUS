import Link from "next/link";

import type { PlanesMetasDatos } from "../../lib/planes-metas-datos";
import { AgregarMetaV2 } from "./agregar-meta-v2";
import { MetaV2 } from "./meta-v2";
import { CifraGrandeV2, IconoV2, PantallaV2 } from "./pantalla-v2";
import { SimuladorDeMetaV2 } from "./simulador-de-meta-v2";
import { vistasDe } from "./vistas-v2";

const CLASE_DE_VEREDICTO = { pos: "mk-pos", aviso: "mk-warn", neutro: "mk-info" } as const;

/**
 * Planes · Metas de `/m` v2: el mockup `Planes-Metas.dc.html`, con su marcado y sus clases. De
 * servidor; lo único de cliente es el deslizador del simulador.
 */
export function PlanesMetasV2({
  datos,
  fmt,
  inicial,
  hrefAdministrar,
}: {
  datos: PlanesMetasDatos;
  fmt: (n: number) => string;
  /** La inicial de la persona, para el botón de cuenta. */
  inicial: string;
  /** Donde se crean y se borran las metas (lo demás, en la hoja de cada una). */
  hrefAdministrar: string;
}) {
  const { vm, moneda, hoyISO, gestionables } = datos;
  const tono = vm.veredicto.tono;
  return (
    <PantallaV2
      ojo={vm.ojo}
      titulo="Planes"
      etiquetaVistas="Vistas de Planes"
      vistas={vistasDe("planes", "metas")}
      derecha={
        <Link className="mk-ib mk-av" href="/m/perfil" aria-label="Cuenta y configuración">
          {inicial}
        </Link>
      }
    >
      <div className="mk-hero" data-planes-metas-v2>
        <div className="mk-lb">{vm.etiqueta}</div>
        <CifraGrandeV2 texto={fmt(vm.ahorrado)} />
        <div className={`mk-vd ${CLASE_DE_VEREDICTO[tono]}`}>
          <IconoV2 chico d={tono === "pos" ? "M5 12l5 5 9-10" : "M12 8v5M12 16.5v.5"}>
            {tono === "pos" ? null : <circle cx="12" cy="12" r="9" />}
          </IconoV2>
          {vm.veredicto.texto}
        </div>
      </div>

      {vm.metas.map((m) =>
        gestionables?.[m.id] ? (
          // Con la meta guardada a mano, la tarjeta se toca y abre su hoja: aportar, retirar, editar.
          <MetaV2 key={m.id} tarjeta={m} meta={gestionables[m.id]!} hoyISO={hoyISO} />
        ) : (
          <div
            className="mk-card"
            style={{ flexDirection: "row", alignItems: "center", padding: "12px 14px" }}
            key={m.id}
            data-meta={m.id}
          >
            <div style={{ position: "relative", width: 56, height: 56, flex: "none" }}>
              <svg
                className="mk-ring"
                width="56"
                height="56"
                viewBox="0 0 36 36"
                aria-hidden="true"
              >
                <circle className="mk-rg" cx="18" cy="18" r="15.915" />
                {m.avance !== null && m.avance > 0 ? (
                  <circle
                    className="mk-rf"
                    cx="18"
                    cy="18"
                    r="15.915"
                    style={{ strokeDasharray: `${m.avance} 100`, stroke: m.color ?? undefined }}
                  />
                ) : null}
              </svg>
              <span
                className="mk-num"
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "grid",
                  placeItems: "center",
                  fontSize: 13,
                }}
              >
                {m.avance === null ? "—" : `${m.avance}%`}
              </span>
            </div>
            <div className="mk-col mk-gr1" style={{ gap: 2 }}>
              <b>{m.nombre}</b>
              <span className="mk-sub">{m.detalle}</span>
              <span className="mk-note">{m.nota}</span>
            </div>
          </div>
        ),
      )}

      {vm.simulador ? (
        <SimuladorDeMetaV2 simulador={vm.simulador} moneda={moneda} hoyISO={hoyISO} />
      ) : null}

      {vm.vacio ? (
        <div className="mk-card" data-sin-metas>
          <b>{vm.vacio.titulo}</b>
          <span className="mk-note">{vm.vacio.nota}</span>
        </div>
      ) : null}

      {/* Agregar una meta, en su hoja (ola 2 del doc 24); aportar, retirar, corregirla y borrarla,
          en la hoja de cada una. Gastar del frasco y sus movimientos siguen en la pantalla de
          siempre, a un toque. */}
      <div className="mk-r" style={{ justifyContent: "center", flexWrap: "wrap" }}>
        <AgregarMetaV2 />
        <Link className="mk-pl" href={hrefAdministrar}>
          Gastar y movimientos
        </Link>
      </div>
    </PantallaV2>
  );
}
