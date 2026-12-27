"use client";

import type { ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import { formaDelEsqueleto } from "../lib/esqueleto-segun-ruta";
import { HuecoDelFab } from "./form-kit/hueco-del-fab";

/**
 * Elige el esqueleto de la pantalla que viene, con el shell v2 encendido. De cliente solo porque
 * `loading.tsx` no recibe la ruta; los dos esqueletos llegan ya armados del servidor.
 */
export function EsqueletoSegunRuta({ v2, anterior }: { v2: ReactNode; anterior: ReactNode }) {
  const pathname = usePathname() ?? "/m";
  const forma = formaDelEsqueleto(pathname, useSearchParams());
  return (
    <>
      {forma.cabecera === "v2" ? v2 : anterior}
      {forma.mas ? <HuecoDelFab /> : null}
    </>
  );
}
