"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { NUCLEOS } from "@/lib/constants/nav-v2";

import { insigniaDe, itemsDeBarraMovil } from "../lib/barra-inferior-movil";
import { contarInsignias, type Insignias } from "../lib/insignias";
import { ATRIBUTO } from "../lib/cuenta-v2";
import { useRegistroDeRutasV2 } from "./v2/volver-v2";

/** Cuánto vale lo ya contado: navegar dentro de ese minuto no vuelve a pedirlo. */
const VIGENCIA_DE_INSIGNIAS_MS = 60_000;
/** Lo último contado. Vive fuera del componente: la barra está en el layout y no se remonta. */
let ultimas: { cuando: number; insignias: Insignias } | null = null;

/**
 * Las insignias, pedidas después de pintar (doc 22, PR 2): ninguna navegación las espera. Se
 * vuelven a pedir al navegar si pasó más de un minuto. Si el pedido falla, no hay insignias y la
 * barra queda como siempre.
 */
function useInsignias(pathname: string): Insignias | null {
  const [insignias, setInsignias] = useState<Insignias | null>(ultimas?.insignias ?? null);
  const apagadas = useInsigniasApagadas();
  useEffect(() => {
    if (apagadas) return;
    if (ultimas && Date.now() - ultimas.cuando < VIGENCIA_DE_INSIGNIAS_MS) {
      setInsignias(ultimas.insignias);
      return;
    }
    let vigente = true;
    contarInsignias()
      .then((i) => {
        ultimas = { cuando: Date.now(), insignias: i };
        if (vigente) setInsignias(i);
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [pathname, apagadas]);
  return apagadas ? null : insignias;
}

/**
 * Si la persona apagó las insignias en Cuenta › Apariencia y accesibilidad (`data-sin-insignias`
 * en `<html>`, lo pone el guion de arranque). Se sigue el atributo: la barra vive en el layout y
 * no se remonta al volver de Cuenta.
 */
function useInsigniasApagadas(): boolean {
  const [apagadas, setApagadas] = useState(false);
  useEffect(() => {
    const html = document.documentElement;
    const leer = () => setApagadas(html.hasAttribute(ATRIBUTO.sinInsignias));
    leer();
    const observador = new MutationObserver(leer);
    observador.observe(html, { attributes: true, attributeFilter: [ATRIBUTO.sinInsignias] });
    return () => observador.disconnect();
  }, []);
  return apagadas;
}

/**
 * La barra inferior de `/m`: los cinco núcleos. Detrás de `mShellV2Enabled()`; quien la monta es
 * el layout de `(app)`, que decide por la bandera.
 *
 * Son enlaces con `aria-current="page"`, no un `tablist`: llevan a RUTAS, no intercambian paneles
 * (la misma decisión de las pestañas de núcleo y de la barra de la web, #818).
 *
 * La etiqueta se lee siempre, también en el núcleo inactivo: un ícono solo obliga a recordar qué
 * era, y en una barra que se estrena nadie lo recuerda todavía.
 */
export function BarraInferiorMovil() {
  const pathname = usePathname() ?? "/m";
  // Volver con contexto (doc 22, PR 3): de qué pantalla se viene.
  useRegistroDeRutasV2(pathname);
  const searchParams = useSearchParams();
  const items = itemsDeBarraMovil(pathname, searchParams?.toString() ?? null);
  const insignias = useInsignias(pathname);
  if (items.length === 0) return null;
  const indiceActivo = items.findIndex((it) => it.activo);

  return (
    <>
      <nav
        className="ms2-barra"
        aria-label="Núcleos"
        /* La píldora del núcleo activo es UNA, y se desliza: su posición es el índice del activo.
         La barra vive en el layout y no se remonta al navegar, así que el cambio de índice es
         una transición y no un salto. Sin activo (una ruta sin núcleo) la píldora se oculta. */
        data-activo={indiceActivo >= 0 ? "si" : "no"}
        style={{ "--ms2-activo": Math.max(indiceActivo, 0) } as CSSProperties}
      >
        {/* Solo en escritorio (`escritorio-v2.css`, desde 900 px): la marca arriba y la cuenta abajo.
          En el teléfono no se muestran: la barra de abajo son los cinco núcleos y nada más. */}
        <span className="ms2-marca" aria-hidden="true">
          <span className="ms2-marca-nombre">
            CARTERA<i>+</i>
          </span>
          <span className="ms2-marca-iso">
            C<i>+</i>
          </span>
        </span>
        {items.map((it) => {
          const clave = NUCLEOS.find((n) => n.id === it.id)?.badgeKey;
          const insignia = insigniaDe(clave, clave ? insignias?.[clave] : null);
          return (
            <Link
              key={it.id}
              href={it.hrefM}
              className={`ms2-item${it.activo ? " on" : ""}`}
              aria-current={it.activo ? "page" : undefined}
            >
              <IconoDeNucleo id={it.id} />
              <span className="ms2-etq">{it.etiqueta}</span>
              {insignia ? (
                <>
                  <span className="ms2-insignia" aria-hidden="true" data-insignia={clave}>
                    {insignia.visible}
                  </span>
                  <span className="ms2-oculto">, {insignia.texto}</span>
                </>
              ) : null}
            </Link>
          );
        })}
      </nav>
      {/* La cuenta, al pie de la barra lateral (solo escritorio): fuera de la barra, para que la
          barra siga siendo los cinco núcleos y nada más. */}
      <Link href="/m/perfil" className="ms2-cuenta" aria-label="Cuenta y configuración">
        <svg className="ms2-ico" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
        </svg>
        <span className="ms2-cuenta-nombre">Cuenta y configuración</span>
      </Link>
    </>
  );
}

/**
 * Los íconos de la barra son los del mockup aprobado (`.tb` en
 * `docs/cartera-plus-redesign/mockups/*.dc.html`), trazo por trazo: sol, flechas, diana, capas y
 * la ficha «C+» del asesor. No salen del juego de íconos de la app a propósito.
 */
function IconoDeNucleo({ id }: { id: string }) {
  if (id === "asesor")
    return (
      <span className="ms2-cp" aria-hidden="true">
        C<i>+</i>
      </span>
    );
  return (
    <svg className="ms2-ico" viewBox="0 0 24 24" aria-hidden="true">
      {id === "hoy" ? (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      ) : id === "flujo" ? (
        <path d="M7 20V4M7 4L3 8M7 4l4 4M17 4v16M17 20l-4-4M17 20l4-4" />
      ) : id === "planes" ? (
        <>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1" />
        </>
      ) : (
        <path d="M12 2l9 5-9 5-9-5zM3 12l9 5 9-5M3 17l9 5 9-5" />
      )}
    </svg>
  );
}
