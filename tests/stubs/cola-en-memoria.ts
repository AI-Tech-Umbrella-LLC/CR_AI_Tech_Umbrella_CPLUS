/**
 * Un PostgREST mínimo en memoria: los filtros que usa la ingesta, `update` que solo toca lo que
 * calza (los reclamos atómicos) y las reglas de `ingest_proposals` que importan acá: el único
 * (cuenta, external_ref), el monto obligatorio fuera de 'sin_monto' y 'discarded', y `merged_into`,
 * que vuelve a null cuando se borra ese movimiento (`on delete set null`). También
 * `guardar_pago_del_telefono` y la copia de `llego_por` al gasto (migración 20261227000001); la función
 * de verdad, con peticiones simultáneas, se prueba en tests/rls/pagos-por-notificacion.rls.test.ts.
 */
export type FilaMem = Record<string, unknown>;
type Error = { code: string; message: string };
type Filtro = (f: FilaMem) => boolean;

export interface BaseEnMemoria {
  tablas: Record<string, FilaMem[]>;
  /** Corre antes de cada escritura; si devuelve un error, la escritura falla. */
  fallar: (
    tabla: string,
    op: "insert" | "update" | "delete" | "upsert",
    datos: FilaMem,
  ) => Error | null;
  /** Lo mismo para las lecturas, con las columnas que se piden (por ejemplo, una que no existe). */
  fallarLectura: (tabla: string, columnas: string) => Error | null;
  from(tabla: string): unknown;
  /** false = la migración 20261227000001 no está aplicada. */
  conNotificaciones: boolean;
  rpc(fn: string, args: Record<string, unknown>): Promise<{ data: unknown; error: Error | null }>;
}

const DIEZ_MINUTOS = 10 * 60_000;

const cuenta = (f: FilaMem) => f.household_id ?? f.user_id;

export function baseEnMemoria(tablas: Record<string, FilaMem[]> = {}): BaseEnMemoria {
  let n = 0;
  const copiarLlegoPor = (f: FilaMem) => {
    if (f.status !== "confirmed" || !f.merged_into || !f.llego_por) return;
    const gasto = (tablas.transactions ?? []).find((t) => t.id === f.merged_into);
    if (gasto) gasto.llego_por = f.llego_por;
  };
  const base: BaseEnMemoria = {
    tablas,
    fallar: () => null,
    fallarLectura: () => null,
    conNotificaciones: true,
    async rpc(fn, args) {
      if (fn !== "guardar_pago_del_telefono" || !base.conNotificaciones) {
        return { data: null, error: { code: "PGRST202", message: "no existe" } };
      }
      const pago = args.p_pago as FilaMem;
      const canal = args.p_canal as string;
      const cola = (tablas.ingest_proposals ??= []);
      const listo = (resultado: string, id?: unknown) => ({
        data: { resultado, ...(id ? { id } : {}) },
        error: null,
      });
      const suyas = cola.filter((f) => f.user_id === pago.user_id);
      const ref = pago.external_ref;
      const refs = (f: FilaMem) => (f.refs_telefono as string[] | null | undefined) ?? [];
      const canales = (f: FilaMem) => (f.llego_por as string[] | null | undefined) ?? ["toque"];
      if (
        suyas.some((f) => f.external_ref === ref || refs(f).includes(ref as string)) ||
        (tablas.transactions ?? []).some(
          (t) => t.user_id === pago.user_id && t.external_ref === ref,
        )
      ) {
        return listo("repetido");
      }
      const sinVer = suyas.some(
        (f) =>
          f.source_kind === "apple_wallet" &&
          Date.parse(f.created_at as string) > Date.now() - DIEZ_MINUTOS &&
          !(args.p_vistos as unknown[]).includes(f.id),
      );
      if (sinVer) return listo("cambio");
      if (args.p_unir_a) {
        const f = suyas.find((x) => x.id === args.p_unir_a);
        const otroMonto =
          f?.amount != null &&
          pago.amount != null &&
          (f.amount !== pago.amount || f.currency !== pago.currency);
        if (!f || canales(f).includes(canal) || otroMonto) return listo("cambio");
        const completa = f.status === "sin_monto" && pago.amount !== null;
        const falla = base.fallar("ingest_proposals", "update", pago);
        if (falla) return { data: null, error: falla };
        Object.assign(f, {
          llego_por: [...canales(f), canal],
          refs_telefono: [...refs(f), ref],
          card_last4: f.card_last4 ?? pago.card_last4,
          wallet_card: f.wallet_card ?? pago.wallet_card,
          ...(completa
            ? {
                amount: pago.amount,
                currency: pago.currency,
                confidence: pago.confidence,
                status: "pending",
              }
            : {}),
        });
        copiarLlegoPor(f);
        return listo(completa ? "completado" : "unido", f.id);
      }
      const falla = base.fallar("ingest_proposals", "insert", pago);
      if (falla) return { data: null, error: falla };
      n += 1;
      const id = `ingest_proposals-${n}`;
      cola.push({
        ...pago,
        id,
        created_at: new Date().toISOString(),
        kind: "gasto",
        bank_code: null,
        source_kind: "apple_wallet",
        status: pago.amount === null ? "sin_monto" : "pending",
        llego_por: [canal],
        refs_telefono: null,
        merged_into: null,
      });
      return listo("creado", id);
    },
    from(tabla) {
      const filas = (tablas[tabla] ??= []);
      const filtros: Filtro[] = [];
      let op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
      let lote: FilaMem[] = [];
      let choque: { cols: string[]; ignorar: boolean } = { cols: [], ignorar: false };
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
        if (op === "upsert") {
          // `on conflict`: con ignoreDuplicates devuelve solo las filas que entraron.
          const tocadas: FilaMem[] = [];
          for (const d of lote) {
            const ya = filas.find((f) => choque.cols.every((c) => f[c] === d[c]));
            if (ya && choque.ignorar) continue;
            if (ya) Object.assign(ya, d);
            else filas.push({ ...d });
            tocadas.push(ya ?? d);
          }
          return { data: tocadas, error: null };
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
          if (tabla === "ingest_proposals" && "merged_into" in datos) out.forEach(copiarLlegoPor);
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
        upsert: (d: FilaMem | FilaMem[], o: { onConflict: string; ignoreDuplicates?: boolean }) => (
          (op = "upsert"),
          (lote = [d].flat()),
          (datos = lote[0] ?? {}),
          (choque = { cols: o.onConflict.split(","), ignorar: o.ignoreDuplicates === true }),
          q
        ),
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
