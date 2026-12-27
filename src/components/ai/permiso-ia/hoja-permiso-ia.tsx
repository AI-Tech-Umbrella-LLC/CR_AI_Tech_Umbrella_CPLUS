"use client";

import { Modal } from "@/components/ui/modal";

import { PermisoIA, TITULO_PERMISO_IA } from "./permiso-ia";

/** El permiso en una ventana, para la web de escritorio. Cerrarla es dejarlo como estaba. */
export function HojaPermisoIA({ alCerrar }: { alCerrar: (permitio: boolean) => void }) {
  return (
    <Modal title={TITULO_PERMISO_IA} onClose={() => alCerrar(false)}>
      <div className="modal-body">
        <PermisoIA piel="web" conTitulo={false} alDecidir={alCerrar} />
      </div>
    </Modal>
  );
}
