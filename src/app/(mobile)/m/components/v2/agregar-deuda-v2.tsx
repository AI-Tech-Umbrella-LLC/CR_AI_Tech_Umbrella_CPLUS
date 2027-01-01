"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Ruta directa y no el barrel: componente de cliente, y el barrel re-exporta servicios.
import { addDebtAction } from "@/modules/control/api/actions";

import { DebtForm } from "../../(app)/deudas/debt-form";
import { HojaV2 } from "./hoja-v2";

/**
 * «Agregar deuda» en Planes · Deudas v2 (ola 2 del doc 24, artboard `C-Deudas-Nueva`): la hoja
 * con lo indispensable —nombre, saldo, cuota y tasa— y el resto tras «Más datos». Guarda con la
 * acción de siempre (`addDebtAction`).
 */
export function AgregarDeudaV2() {
  const router = useRouter();
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button
        type="button"
        className="mk-pl"
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
        data-agregar-deuda
      >
        Agregar deuda
      </button>
      <HojaV2 abierta={abierta} titulo="Nueva deuda" alCerrar={() => setAbierta(false)}>
        {abierta ? (
          <div className="mkv-hoja-form">
            <DebtForm
              compacto
              action={addDebtAction}
              submitLabel="Guardar deuda"
              successMessage="Deuda registrada"
              onSuccess={() => {
                setAbierta(false);
                router.refresh();
              }}
            />
          </div>
        ) : null}
      </HojaV2>
    </>
  );
}
