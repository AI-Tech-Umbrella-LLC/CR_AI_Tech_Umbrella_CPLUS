import "../../sistema-v2.css";
import { formatMoney, formatPct1 } from "@/lib/format";

export type ColumnaV2 = {
  clave: string;
  titulo: string;
  tipo?: "texto" | "monto" | "porcentaje";
  /** Para `monto`: la moneda de esa columna. */
  moneda?: string;
};
export type FilaV2 = Record<string, string | number>;

/** El texto de una celda: los montos con el formateador de la casa (signo «−» real, sin «-0»). */
export function textoDeCelda(col: ColumnaV2, valor: string | number | undefined): string {
  if (valor === undefined || valor === "") return "";
  if (typeof valor === "string") return valor;
  if (col.tipo === "monto") return formatMoney(valor, col.moneda ?? "CRC");
  if (col.tipo === "porcentaje") return formatPct1(valor);
  return String(valor);
}

/**
 * Tabla financiera del sistema 2.0. Solo muestra: no suma ni calcula; el total, si lo hay, viene
 * hecho por quien la usa (los motores), para que la tabla nunca invente un número.
 *
 * Cifras tabulares y alineadas a la derecha; los negativos con el signo «−» real y el color de
 * negativo; título con `<caption>` y encabezados con `scope`. En un teléfono angosto (menos de
 * 520 px) cada fila se apila con la etiqueta de su columna, sin desplazamiento lateral.
 */
export function TablaFinancieraV2({
  titulo,
  columnas,
  filas,
  total,
}: {
  titulo: string;
  columnas: ColumnaV2[];
  filas: FilaV2[];
  total?: FilaV2;
}) {
  const celda = (col: ColumnaV2, fila: FilaV2, i: number) => {
    const valor = fila[col.clave];
    const negativo = typeof valor === "number" && col.tipo === "monto" && valor < 0;
    return (
      <td
        key={`${col.clave}-${i}`}
        data-tipo={col.tipo ?? "texto"}
        data-etiqueta={col.titulo}
        data-negativo={negativo ? "" : undefined}
      >
        {textoDeCelda(col, valor)}
      </td>
    );
  };
  return (
    <table className="mks-tabla">
      <caption>{titulo}</caption>
      <thead>
        <tr>
          {columnas.map((c) => (
            <th key={c.clave} scope="col" data-tipo={c.tipo ?? "texto"}>
              {c.titulo}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {filas.map((f, i) => (
          <tr key={i}>{columnas.map((c) => celda(c, f, i))}</tr>
        ))}
      </tbody>
      {total ? (
        <tfoot>
          <tr>{columnas.map((c) => celda(c, total, -1))}</tr>
        </tfoot>
      ) : null}
    </table>
  );
}
