"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Ruta directa y no el barrel: componente de cliente, y el barrel re-exporta servicios.
import { addGoalAction } from "@/modules/control/api/actions";

import { GoalForm } from "../../(app)/metas/goal-form";
import { HojaV2 } from "./hoja-v2";

/**
 * «Agregar meta» en Planes · Metas v2 (ola 2 del doc 24, artboard `C-Metas-Nueva`): la hoja con
 * el tipo de ahorro, el nombre, el objetivo y el aporte, y el resto tras «Más datos». Guarda con
 * la acción de siempre (`addGoalAction`).
 */
export function AgregarMetaV2() {
  const router = useRouter();
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button
        type="button"
        className="mk-pl"
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
        data-agregar-meta
      >
        Agregar meta
      </button>
      <HojaV2 abierta={abierta} titulo="Nueva meta" alCerrar={() => setAbierta(false)}>
        {abierta ? (
          <div className="mkv-hoja-form">
            <GoalForm
              compacto
              action={addGoalAction}
              submitLabel="Crear meta"
              successMessage="Meta creada"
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
