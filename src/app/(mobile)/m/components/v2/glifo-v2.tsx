import type { GlifoDeMovimiento } from "../../lib/flujo-transacciones-v2";

type Forma = { d: string } | { c: [number, number, number] };

/**
 * Los dibujos de la burbuja de un movimiento, con los trazos de los mockups (`viewBox` 24, sin
 * relleno). Los que ningún mockup dibuja salen de otro que sí: «gasto» es la flecha de «ingreso»
 * hacia abajo; «traslado», «meta» e «inversión» son los de Flujo, Planes y Patrimonio en la barra.
 */
const FORMAS: Record<GlifoDeMovimiento, Forma[]> = {
  carrito: [{ d: "M3 4h2l2.5 11h10L20 7H6.5" }, { c: [9, 19, 1.3] }, { c: [17, 19, 1.3] }],
  cubiertos: [{ d: "M6 3v8M4 3v5a2 2 0 0 0 4 0V3M6 11v10M17 3c-2 2-3 5-3 8h3v10" }],
  auto: [{ d: "M5 16l1.5-6h11L19 16M3 16h18v3H3z" }],
  corazon: [{ d: "M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z" }],
  casa: [{ d: "M3 11l9-8 9 8M5 10v10h14V10" }],
  ingreso: [{ d: "M12 19V5M6 11l6-6 6 6" }],
  gasto: [{ d: "M12 5v14M6 13l6 6 6-6" }],
  pregunta: [
    { c: [12, 12, 9] },
    { d: "M9.5 9.3a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17v.4" },
  ],
  traslado: [{ d: "M7 20V4M7 4L3 8M7 4l4 4M17 4v16M17 20l-4-4M17 20l4-4" }],
  meta: [{ c: [12, 12, 9] }, { c: [12, 12, 5] }, { c: [12, 12, 1] }],
  inversion: [{ d: "M12 2l9 5-9 5-9-5zM3 12l9 5 9-5M3 17l9 5 9-5" }],
};

export function GlifoV2({
  glifo,
  className,
}: {
  glifo: GlifoDeMovimiento;
  /** Clases del mockup que se suman a `ic` (el tamaño chico `s`, un tono). */
  className?: string;
}) {
  return (
    <svg
      className={className ? `mk-ic ${className}` : "mk-ic"}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      {FORMAS[glifo].map((f, i) =>
        "d" in f ? <path key={i} d={f.d} /> : <circle key={i} cx={f.c[0]} cy={f.c[1]} r={f.c[2]} />,
      )}
    </svg>
  );
}
