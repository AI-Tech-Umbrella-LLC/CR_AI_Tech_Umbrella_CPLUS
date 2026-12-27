/**
 * Un PostgREST mínimo en memoria: los filtros que usa la ingesta, `update` que solo toca lo que
 * calza (los reclamos atómicos) y las reglas de `ingest_proposals` que importan acá: el único
 * (cuenta, external_ref), el monto obligatorio fuera de 'sin_monto' y 'discarded', y `merged_into`,
 * que vuelve a null cuando se borra ese movimiento (`on delete set null`).
 */
export type FilaMem = Record<string, unknown>;
type Error = { code: string; message: string };
type Filtro = (f: FilaMem) => boolean;

export interface BaseEnMemoria {
  tablas: Record<string, FilaMem[]>;
  /** Corre antes de cada escritura; si devuelve un error, la escritura falla. */
  fallar: (tabla: string, op: "insert" | "update" | "delete", datos: FilaMem) => Error | null;
  /** Lo mismo para las lecturas, con las columnas que se piden (por ejemplo, una que no existe). */
  fallarLectura: (tabla: string, columnas: string) => Error | null;
  from(tabla: string): unknown;
}

const cuenta = (f: FilaMem) => f.household_id ?? f.user_id;

export function baseEnMemoria(tablas: Record<string, FilaMem[]> = {}): BaseEnMemoria {
  let n = 0;
  const base: BaseEnMemoria = {
    tablas,
    fallar: () => null,
    fallarLectura: () => null,
    from(tabla) {
      const filas = (tablas[tabla] ??= []);
      const filtros: Filtro[] = [];
      let op: "select" | "insert" | "update" | "delete" = "select";
      let datos: FilaMem = {};
      let columnas = "";
      let orden: { col: string; asc: boolean } | null = null;
      let tope = Infinity;
      let salto = 0;

      const montoValido = (f: FilaMem) =>
        tabla !== "ingest_proposals" ||
        f.amount !== null ||
        ["sin_monto", "discarded"].includes(f.status as string);
      const CHECK: Error = { code: "23514", message: "check" };

      const correr = (): { data: FilaMem[] | null; error: Error | null } => {
        if (op !== "select") {
          const falla = base.fallar(tabla, op, datos);
          if (falla) return { data: null, error: falla };
        } else {
          const falla = base.fallarLectura(tabla, columnas);
          if (falla) return { data: null, error: falla };
        }
        if (op === "insert") {
          if (!montoValido(datos)) return { data: null, error: CHECK };
          const choca =
            datos.external_ref &&
            filas.some((f) => cuenta(f) === cuenta(datos) && f.external_ref === datos.external_ref);
          if (choca) return { data: null, error: { code: "23505", message: "único" } };
          n += 1;
          const fila = { id: `${tabla}-${n}`, created_at: new Date().toISOString(), ...datos };
          filas.push(fila);
          return { data: [fila], error: null };
        }
        let out = filas.filter((f) => filtros.every((x) => x(f)));
        if (op === "update") {
          if (out.some((f) => !montoValido({ ...f, ...datos })))
            return { data: null, error: CHECK };
          out.forEach((f) => Object.assign(f, datos));
        }
        if (op === "delete") {
          tablas[tabla] = filas.filter((f) => !out.includes(f));
          const borrados = new Set(out.map((f) => f.id));
          if (tabla === "transactions")
            for (const p of tablas.ingest_proposals ?? [])
              if (borrados.has(p.merged_into)) p.merged_into = null;
        }
        if (orden) {
          const { col, asc } = orden;
          out = [...out].sort(
            (a, b) => (String(a[col]) < String(b[col]) ? -1 : 1) * (asc ? 1 : -1),
          );
        }
        return { data: out.slice(salto, salto + tope).map((f) => ({ ...f })), error: null };
      };
      const una = async () => {
        const { data, error } = correr();
        return { data: data?.[0] ?? null, error };
      };

      const q = {
        select: (c = "") => ((columnas = c), q),
        insert: (d: FilaMem) => ((op = "insert"), (datos = d), q),
        update: (d: FilaMem) => ((op = "update"), (datos = d), q),
        delete: () => ((op = "delete"), q),
        not: (c: string, _is: "is", v: null) => (filtros.push((f) => (f[c] ?? null) !== v), q),
        eq: (c: string, v: unknown) => (filtros.push((f) => f[c] === v), q),
        neq: (c: string, v: unknown) => (filtros.push((f) => f[c] !== v), q),
        in: (c: string, v: unknown[]) => (filtros.push((f) => v.includes(f[c])), q),
        is: (c: string, v: unknown) => (filtros.push((f) => (f[c] ?? null) === v), q),
        gte: (c: string, v: string) => (filtros.push((f) => f[c] != null && String(f[c]) >= v), q),
        lte: (c: string, v: string) => (filtros.push((f) => f[c] != null && String(f[c]) <= v), q),
        order: (col: string, o?: { ascending?: boolean }) => (
          (orden = { col, asc: o?.ascending !== false }),
          q
        ),
        limit: (t: number) => ((tope = t), q),
        range: (a: number, b: number) => ((salto = a), (tope = b - a + 1), q),
        single: una,
        maybeSingle: una,
        then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) =>
          Promise.resolve(correr()).then(ok, ko),
      };
      return q;
    },
  };
  return base;
}
