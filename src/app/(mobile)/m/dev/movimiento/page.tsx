import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { VitrinaMovimiento } from "./vitrina-movimiento";

/**
 * La vitrina interna del movimiento firma (Experience 2.0, M5 · paso 15, doc 21): cada estado de
 * interacción aprobado, con su token, para repetirlo, verlo en cámara lenta y con «Reducir
 * movimiento».
 *
 * La misma puerta que `/m/dev/sistema`: VERCEL_ENV === "production" → notFound(). No lee ni
 * escribe datos (sin Supabase, sin servicios, sin Server Actions) y no está en ningún menú.
 */
export const metadata: Metadata = {
  title: "Movimiento firma · interno",
  robots: { index: false, follow: false },
};

export default function VitrinaMovimientoPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return <VitrinaMovimiento />;
}
