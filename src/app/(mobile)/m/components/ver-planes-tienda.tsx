"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { capacitorPlatform } from "@/lib/capacitor/native";

/**
 * «Ver planes» para quien paga en la tienda. Misma regla que «Cambiar de plan» en `/m/perfil`:
 * solo dentro de la app y en un dispositivo de esa misma tienda (una suscripción de Google Play no
 * se cambia desde un iPhone). En cualquier otro lado queda el texto informativo.
 */
export function VerPlanesTienda({
  plataforma,
  textoSinCompra,
}: {
  plataforma: "ios" | "android";
  textoSinCompra: string;
}) {
  const [mismaTienda, setMismaTienda] = useState(false);
  useEffect(() => setMismaTienda(capacitorPlatform() === plataforma), [plataforma]);

  if (!mismaTienda) {
    return (
      <p className="muted" style={{ margin: "16px 0 0", fontSize: 13 }}>
        {textoSinCompra}
      </p>
    );
  }
  return (
    <Link
      href="/m/perfil/plan"
      className="m-btn m-btn-block m-btn-primary"
      style={{ marginTop: 16 }}
    >
      Ver planes
    </Link>
  );
}
