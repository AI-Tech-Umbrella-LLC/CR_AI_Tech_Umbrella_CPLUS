"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { itemsDeBarraMovil } from "../lib/barra-inferior-movil";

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
  const searchParams = useSearchParams();
  const items = itemsDeBarraMovil(pathname, searchParams?.toString() ?? null);
  if (items.length === 0) return null;
  const indiceActivo = items.findIndex((it) => it.activo);

  return (
    <nav
      className="ms2-barra"
      aria-label="Núcleos"
      /* La píldora del núcleo activo es UNA, y se desliza: su posición es el índice del activo.
         La barra vive en el layout y no se remonta al navegar, así que el cambio de índice es
         una transición y no un salto. Sin activo (una ruta sin núcleo) la píldora se oculta. */
      data-activo={indiceActivo >= 0 ? "si" : "no"}
      style={{ "--ms2-activo": Math.max(indiceActivo, 0) } as CSSProperties}
    >
      {items.map((it) => (
        <Link
          key={it.id}
          href={it.hrefM}
          className={`ms2-item${it.activo ? " on" : ""}`}
          aria-current={it.activo ? "page" : undefined}
        >
          <IconoDeNucleo id={it.id} />
          <span className="ms2-etq">{it.etiqueta}</span>
        </Link>
      ))}
    </nav>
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
