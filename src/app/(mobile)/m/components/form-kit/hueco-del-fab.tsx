/**
 * El lugar del «+» mientras la pantalla carga. El botón lo monta cada página, y la barra de abajo
 * le cede el sitio solo si está (`.m-shell:has(.m-fab) .ms2-barra`): sin este hueco, la barra se
 * ensanchaba durante la carga y se volvía a achicar al llegar la página.
 *
 * Lleva la clase del botón para medir y ubicarse igual que él, también en escritorio. No se ve, no
 * se toca y no se lee: un «+» a la vista que no abre nada sería peor que su lugar vacío.
 */
export function HuecoDelFab() {
  return <span className="m-fab" style={{ visibility: "hidden" }} aria-hidden data-hueco-del-fab />;
}
