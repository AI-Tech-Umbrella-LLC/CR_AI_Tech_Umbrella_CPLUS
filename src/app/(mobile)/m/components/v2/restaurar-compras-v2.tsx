"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { isCapacitor } from "@/lib/capacitor/native";
import { restaurar } from "@/lib/capacitor/purchases-sesion";

/**
 * «Restaurar compras» suelto, para la pantalla sin planes: quien ya pagó en la tienda tiene que
 * poder recuperar su plan aunque no se venda nada nuevo. Solo dentro de la app.
 */
export function RestaurarComprasV2() {
  const router = useRouter();
  const [enLaApp, setEnLaApp] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => setEnLaApp(isCapacitor()), []);
  if (!enLaApp) return null;

  const restaurarCompras = async () => {
    setOcupado(true);
    setAviso(null);
    const r = await restaurar();
    setOcupado(false);
    if (!r.ok) return setAviso(r.error);
    if (!r.activa) {
      return setAviso("No encontramos compras para restaurar en esta cuenta de la tienda.");
    }
    // El plan lo escribe el aviso de la tienda, que puede tardar: si ya llegó, el muro deja pasar.
    setAviso("Encontramos tu compra. Tu plan se activa en unos minutos.");
    router.replace("/m");
    router.refresh();
  };

  return (
    <>
      <button
        type="button"
        className="mk-lk mkv-enlace"
        disabled={ocupado}
        onClick={() => void restaurarCompras()}
      >
        {ocupado ? "Restaurando…" : "Restaurar compras"}
      </button>
      {aviso ? (
        <p className="mk-note mk-c" role="status" style={{ order: 9, width: "100%" }}>
          {aviso}
        </p>
      ) : null}
    </>
  );
}
