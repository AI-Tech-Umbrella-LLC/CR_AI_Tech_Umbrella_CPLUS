"use client";

/**
 * Importar el archivo del banco en la web: el botón que abre la ventana. El archivo se compara con
 * lo registrado antes de guardar nada (ver `archivo-del-banco/ventana-del-archivo`).
 */
import dynamic from "next/dynamic";
import { useState } from "react";

import { Icon } from "@/components/ui/icon";
import type { Account } from "@/modules/financial-base/types";

/** La ventana se trae al abrirla: la mayoría de las visitas no importa nada. */
const VentanaDelArchivo = dynamic(() =>
  import("./archivo-del-banco/ventana-del-archivo").then((m) => m.VentanaDelArchivo),
);

export function CsvImportButton({ accounts }: { accounts: Account[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn btn-ghost"
        style={{ border: "1px solid var(--line)" }}
        onClick={() => setOpen(true)}
      >
        <Icon name="upload" width={2} /> Importar CSV
      </button>
      {open ? <VentanaDelArchivo onClose={() => setOpen(false)} accounts={accounts} /> : null}
    </>
  );
}
