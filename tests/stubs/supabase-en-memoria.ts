/**
 * Un cliente de Supabase en memoria que FILTRA, ORDENA y ESCRIBE de verdad, y anota cada escritura.
 * Para comparar dos caminos sobre los mismos datos. Un verbo que no conoce falla en voz alta.
 */
export type Fila = Record<string, unknown>;
export type Escritura = { tabla: string; verbo: string; valor?: unknown; filas: number };

/** Lo que Postgres completa solo al insertar (`20260609000001_linked_transactions.sql`). */
const POR_DEFECTO: Record<string, Fila> = {
  budget_items: { source_kind: "manual", source_id: null },
};

export function supabaseEnMemoria(inicial: Record<string, Fila[]>, usuario: { id: string } | null) {
  const tablas: Record<string, Fila[]> = structuredClone(inicial);
  const escrituras: Escritura[] = [];
  const lecturas: string[] = [];
  /**
   * ¿Falla esta LECTURA? Recibe la tabla y sus filtros («period_month=11»). «error» responde como
   * Supabase (`{ data: null, error }`, sin lanzar); «lanza» es la red caída.
   */
  const fallas = {
    lectura: (_tabla: string, _filtros: string[]): "error" | "lanza" | false => false,
  };
  let sello = 0;

  const from = (tabla: string) => {
    // Leer una tabla que no existe no la crea: el estado final se compara entero.
    const filas = () => tablas[tabla] ?? [];
    const agregar = (...f: Fila[]) => (tablas[tabla] ??= []).push(...f);
    const filtros: ((f: Fila) => boolean)[] = [];
    const dichos: string[] = [];
    const orden: [string, boolean][] = [];
    let tope: [number, number] | null = null;
    let accion: { verbo: string; valor?: Fila | Fila[]; conflicto?: string } = { verbo: "select" };
    let contar = false;
    let lanza = false;

    const con = (p: (f: Fila) => boolean) => (filtros.push(p), q);
    const cmp = (c: string, prueba: (n: number) => boolean) => (v: string | number) =>
      con((f) => f[c] != null && prueba(f[c]! < v ? -1 : f[c] === v ? 0 : 1));
    const nueva = (x: Fila) => ({ id: `${tabla}-${++sello}`, ...POR_DEFECTO[tabla], ...x });

    const correr = () => {
      const { verbo, valor, conflicto } = accion;
      const halladas = () => filas().filter((f) => filtros.every((p) => p(f)));
      if (verbo === "select") {
        lecturas.push(tabla);
        const falla = fallas.lectura(tabla, dichos);
        if (falla === "lanza" || (falla && lanza)) throw new Error(`base caída: ${tabla}`);
        if (falla) return { data: null, error: { message: `base caída: ${tabla}` }, count: null };
        let r = halladas();
        for (const [c, asc] of [...orden].reverse())
          r = [...r].sort(
            (a, b) =>
              (String(a[c]) < String(b[c]) ? -1 : String(a[c]) > String(b[c]) ? 1 : 0) *
              (asc ? 1 : -1),
          );
        const count = contar ? r.length : null;
        if (tope) r = r.slice(tope[0], tope[1] + 1);
        return { data: structuredClone(r), error: null, count };
      }
      let tocadas: Fila[] = [];
      if (verbo === "insert") {
        tocadas = [valor!].flat().map(nueva);
        agregar(...tocadas);
      } else if (verbo === "upsert") {
        const claves = conflicto!.split(",");
        for (const x of [valor!].flat()) {
          const ya = filas().find((f) => claves.every((c) => f[c] === x[c]));
          if (ya) tocadas.push(Object.assign(ya, x));
          else {
            const f = nueva(x);
            agregar(f);
            tocadas.push(f);
          }
        }
      } else if (verbo === "update") {
        tocadas = halladas();
        tocadas.forEach((f) => Object.assign(f, valor));
      } else {
        tocadas = halladas();
        tablas[tabla] = filas().filter((f) => !tocadas.includes(f));
      }
      escrituras.push({
        tabla,
        verbo,
        valor: structuredClone(verbo === "delete" ? tocadas : valor),
        filas: tocadas.length,
      });
      return { data: structuredClone(tocadas), error: null, count: null };
    };

    const q: Record<string, unknown> = {
      select: (_c?: string, o?: { count?: string }) => ((contar ||= Boolean(o?.count)), q),
      throwOnError: () => ((lanza = true), q),
      eq: (c: string, v: unknown) => (dichos.push(`${c}=${v}`), con((f) => f[c] === v)),
      neq: (c: string, v: unknown) => con((f) => f[c] !== v),
      in: (c: string, v: unknown[]) => con((f) => v.includes(f[c])),
      is: (c: string, v: unknown) => con((f) => (f[c] ?? null) === v),
      not: (c: string, op: string, v: unknown) => {
        if (op !== "is") throw new Error(`sin simular: not(${op})`);
        return con((f) => (f[c] ?? null) !== v);
      },
      gte: (c: string, v: string) => (dichos.push(`${c}>=${v}`), cmp(c, (n) => n >= 0)(v)),
      gt: (c: string, v: string) => cmp(c, (n) => n > 0)(v),
      lte: (c: string, v: string) => (dichos.push(`${c}<=${v}`), cmp(c, (n) => n <= 0)(v)),
      lt: (c: string, v: string) => cmp(c, (n) => n < 0)(v),
      order: (c: string, o?: { ascending?: boolean }) => (
        orden.push([c, o?.ascending !== false]),
        q
      ),
      limit: (n: number) => ((tope = [0, n - 1]), q),
      range: (a: number, b: number) => ((tope = [a, b]), q),
      insert: (valor: Fila | Fila[]) => ((accion = { verbo: "insert", valor }), q),
      update: (valor: Fila) => ((accion = { verbo: "update", valor }), q),
      delete: () => ((accion = { verbo: "delete" }), q),
      upsert: (valor: Fila | Fila[], o: { onConflict: string }) => (
        (accion = { verbo: "upsert", valor, conflicto: o.onConflict }),
        q
      ),
      maybeSingle: async () => {
        const r = correr();
        return { ...r, data: r.data?.[0] ?? null };
      },
      single: async () => {
        const r = correr();
        return { ...r, data: r.data?.[0] ?? null };
      },
      then: (ok: (v: unknown) => unknown, mal?: (e: unknown) => unknown) =>
        Promise.resolve().then(correr).then(ok, mal),
    };
    return new Proxy(q, {
      get: (o, k) => {
        if (typeof k === "string" && !(k in o)) throw new Error(`sin simular: ${tabla}.${k}`);
        return o[k as string];
      },
    });
  };

  return {
    tablas,
    escrituras,
    lecturas,
    fallas,
    cliente: {
      from,
      rpc: async () => ({ data: null, error: null }),
      auth: { getUser: async () => ({ data: { user: usuario } }) },
    },
  };
}
