"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { Icon } from "@/components/ui/icon";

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

  return (
    <nav className="ms2-barra" aria-label="Núcleos">
      {items.map((it) => (
        <Link
          key={it.id}
          href={it.hrefM}
          className={`ms2-item${it.activo ? " on" : ""}`}
          aria-current={it.activo ? "page" : undefined}
        >
          <Icon name={it.icon} className="ms2-ico" />
          <span className="ms2-etq">{it.etiqueta}</span>
        </Link>
      ))}
    </nav>
  );
}
