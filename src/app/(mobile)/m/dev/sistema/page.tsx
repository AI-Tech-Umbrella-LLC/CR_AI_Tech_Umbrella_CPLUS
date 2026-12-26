import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { VitrinaSistema } from "./vitrina-sistema";

/**
 * La vitrina interna del sistema de diseño 2.0 (Experience 2.0, M5 · paso 14, doc 20): cada
 * componente nuevo con sus variantes y estados, en la apariencia y la dirección que se elijan.
 *
 * NO lee ni escribe datos: sin Supabase, sin servicios, sin Server Actions. Las cifras son
 * constantes de ejemplo de `vitrina-datos.ts`.
 *
 * La puerta es la de `/dev/ui`: VERCEL_ENV === "production" → notFound(). Local y los previews la
 * muestran; el dominio real devuelve 404. Vive FUERA de `(app)` a propósito: no muestra datos de
 * nadie, así que no pide sesión ni entra al espejo de revalidación (`rutas-espejo.ts`), y la
 * auditoría de accesibilidad la abre igual con o sin sesión. El marco `.m-shell` lo pone el layout
 * de `/m`, como en `/m/login`.
 *
 * No está en la navegación ni en ningún menú: se llega escribiendo la URL.
 */
export const metadata: Metadata = {
  title: "Sistema de diseño 2.0 · interno",
  robots: { index: false, follow: false },
};

export default function VitrinaSistemaPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return <VitrinaSistema />;
}
