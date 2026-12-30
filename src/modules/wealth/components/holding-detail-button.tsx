"use client";

import { useState } from "react";
import dynamic from "next/dynamic";

import type { HoldingNativo } from "@/modules/wealth/types";

/**
 * Aparte y diferido: este botón llega por el barrel del módulo a casi todas las pantallas, y el
 * detalle —con sus formularios— solo hace falta al abrirlo.
 */
const HoldingDetailModal = dynamic(() =>
  import("./holding-detail-modal").then((m) => m.HoldingDetailModal),
);

export function HoldingDetailButton({
  holding,
  currentPrice,
  currency,
}: {
  holding: HoldingNativo;
  currentPrice: number | null;
  currency: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn btn-ghost"
        style={{ fontSize: 12, padding: "5px 10px" }}
        onClick={() => setOpen(true)}
      >
        Detalle
      </button>
      {open && (
        <HoldingDetailModal
          holding={holding}
          currentPrice={currentPrice}
          currency={currency}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
