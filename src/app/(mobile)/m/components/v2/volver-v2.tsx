"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { IconoV2 } from "./pantalla-v2";

/**
 * Volver con contexto (doc 22, M6 · paso 16 · PR 3, H-4). El botón de la cabecera iba siempre a un
 * padre fijo: Cuenta volvía a Hoy aunque se hubiera entrado desde Gastos. Ahora:
 *  · si se llegó desde otra pantalla de la app, vuelve a ella (el atrás del navegador: conserva su
 *    desplazamiento y lo que tenía escrito);
 *  · si no (un enlace de afuera, una pestaña nueva, recargar), va al padre, como siempre.
 *
 * El enlace sigue apuntando al padre: sin JavaScript, o abierto en otra pestaña, hace lo de antes.
 */

/** Las rutas visitadas en esta sesión de la app, la última al final. Vive en el módulo: el layout no se remonta. */
const visitadas: string[] = [];

/**
 * Anota cada pantalla a la que se llega. Lo llama la barra de núcleos, que vive en el layout y
 * está en toda pantalla de la app.
 */
export function useRegistroDeRutasV2(ruta: string): void {
  useEffect(() => {
    if (ruta && visitadas[visitadas.length - 1] !== ruta) visitadas.push(ruta);
    if (visitadas.length > 20) visitadas.splice(0, visitadas.length - 20);
  }, [ruta]);
}

/** La pantalla anterior de la app, o `null` si esta es la primera de la sesión. */
export function rutaPrevia(actual: string): string | null {
  const i = visitadas.lastIndexOf(actual);
  return i > 0 ? (visitadas[i - 1] ?? null) : null;
}

export function VolverV2({ padre, nombreDelPadre }: { padre: string; nombreDelPadre: string }) {
  const router = useRouter();
  const ruta = usePathname() ?? "";
  // Al pintar en el servidor no se sabe de dónde se vino: se nombra al padre, que es adonde va
  // sin historial. Al montar se corrige si la anterior es otra pantalla.
  const [previa, setPrevia] = useState<string | null>(null);
  useEffect(() => setPrevia(rutaPrevia(ruta)), [ruta]);

  const vuelveAlPadre = previa === null || previa === padre;
  return (
    <Link
      className="mk-ib"
      href={padre}
      aria-label={vuelveAlPadre ? `Volver a ${nombreDelPadre}` : "Volver"}
      data-volver-v2
      onClick={(e) => {
        if (previa === null || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        router.back();
      }}
    >
      <IconoV2 d="M15 6l-6 6 6 6" />
    </Link>
  );
}
