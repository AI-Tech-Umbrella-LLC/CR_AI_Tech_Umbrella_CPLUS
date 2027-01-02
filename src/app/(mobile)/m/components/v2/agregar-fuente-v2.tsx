"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Ruta directa y no el barrel: componente de cliente, y el barrel re-exporta servicios.
import { registerIncomeSourceAction } from "@/modules/financial-base/api/v2-actions";
import type { CategoryNode } from "@/modules/financial-base/services/categories-service";

import { IncomeSourceForm } from "../../(app)/ingresos/income-form";
import { HojaV2 } from "./hoja-v2";

/**
 * «Agregar fuente» en Flujo · Ingresos v2 (ola 2 del doc 24, artboard `C-Ingresos-Nueva`): la
 * hoja con el nombre, el monto, el tipo y cada cuánto cae; la moneda, la fecha y el activo de una
 * renta, tras «Más datos». Guarda con la acción de siempre (`registerIncomeSourceAction`).
 */
export function AgregarFuenteV2({ incomeTree }: { incomeTree: CategoryNode[] }) {
  const router = useRouter();
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button
        type="button"
        className="mk-pl"
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
        data-agregar-fuente
      >
        Agregar fuente
      </button>
      <HojaV2 abierta={abierta} titulo="Nueva fuente de ingreso" alCerrar={() => setAbierta(false)}>
        {abierta ? (
          <div className="mkv-hoja-form">
            <IncomeSourceForm
              compacto
              allowPassiveStub
              incomeTree={incomeTree}
              action={registerIncomeSourceAction}
              submitLabel="Guardar fuente"
              successMessage="Fuente registrada"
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
