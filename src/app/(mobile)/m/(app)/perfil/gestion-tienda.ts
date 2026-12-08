import { onAppResume } from "../../lib/app-lock";

// Vive en lib/capacitor: también la usa el aviso de tienda del borrado de cuenta.
export { abrirGestionTienda } from "@/lib/capacitor/gestion-tienda";

let esperandoVuelta = false;

/**
 * Al volver de la tienda, relee la pantalla UNA vez (el plan puede haber cambiado). Se usa
 * `resume` y no `browserFinished` porque en Android ya no hay Custom Tab que lo dispare. Tocar
 * «Gestionar» dos veces antes de volver no arma dos escuchas.
 */
export function refrescarAlVolver(refrescar: () => void): void {
  if (esperandoVuelta) return;
  esperandoVuelta = true;
  let handle: { remove: () => Promise<void> } | null = null;
  let disparado = false;
  onAppResume(() => {
    if (disparado) return;
    disparado = true;
    esperandoVuelta = false;
    void handle?.remove();
    refrescar();
  })
    .then((h) => {
      handle = h;
      if (disparado) void h.remove();
    })
    .catch(() => {
      esperandoVuelta = false;
    });
}
