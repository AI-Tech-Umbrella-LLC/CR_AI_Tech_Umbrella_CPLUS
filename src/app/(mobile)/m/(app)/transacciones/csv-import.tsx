"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

import { BottomSheet } from "../../components/form-kit";

/** Lo de adentro de la hoja se trae al abrirla: la mayoría de las visitas no importa nada. */
const CsvImportHoja = dynamic(() => import("./csv-import-hoja").then((m) => m.CsvImportHoja));

/**
 * Importar el archivo del banco en /m/transacciones: la tarjeta que abre la hoja. El archivo se
 * compara con lo registrado antes de guardar nada (ver `csv-import-hoja`).
 */
export function CsvImport({ currency }: { currency: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <div className="card card-p" style={{ marginBottom: 14 }}>
        <div className="between">
          <div style={{ minWidth: 0 }}>
            <div className="sec-title">Importar CSV</div>
            <div className="muted" style={{ fontSize: 11.5, marginTop: 2, lineHeight: 1.45 }}>
              Subí el estado de cuenta de tu banco y agregá solo lo que falta.
            </div>
          </div>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            style={{ flexShrink: 0, marginLeft: 12 }}
            onClick={() => setOpen(true)}
          >
            Subir
          </button>
        </div>
      </div>

      <BottomSheet open={open} onClose={close} title="Importar CSV">
        <CsvImportHoja currency={currency} onClose={close} />
      </BottomSheet>
    </>
  );
}
