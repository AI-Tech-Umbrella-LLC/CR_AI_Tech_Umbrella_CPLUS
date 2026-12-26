import "../../sistema-v2.css";
export type HuesoV2 = "cifra" | "linea" | "tarjeta" | "fila";

/**
 * Esqueleto de carga del sistema 2.0. Reserva el alto que va a tener lo que llega (la cifra, la
 * tarjeta del gráfico, las filas), para que la pantalla no salte al cargar (meta de M4: CLS por
 * debajo de 0,05). Para el lector de pantalla es un solo «Cargando…»; los bloques no se leen.
 * Con menos movimiento no late.
 */
export function EsqueletoV2({
  formas = ["linea", "cifra", "tarjeta", "fila", "fila"],
  texto = "Cargando…",
}: {
  formas?: HuesoV2[];
  texto?: string;
}) {
  return (
    <div className="mks-esqueleto" role="status" aria-live="polite">
      <span className="mks-oculto">{texto}</span>
      {formas.map((f, i) => (
        <span key={i} className="mks-hueso" data-forma={f} aria-hidden="true" />
      ))}
    </div>
  );
}
