/**
 * Una base en memoria para los tests de cobro: los verbos de Supabase que usan esos servicios, con
 * el índice único de `revenuecat_app_user_id` y fallas a pedido.
 */
export type Fila = Record<string, unknown>;
type Verbo = "select" | "update";

export const base = {
  tablas: {} as Record<string, Fila[]>,
  /** ¿Falla esta operación? Recibe la tabla, el verbo y lo que se escribe. */
  falla: ((_t, _v, _p) => false) as (tabla: string, verbo: Verbo, patch?: Fila) => boolean,
  from(nombre: string) {
    const filas = () => (base.tablas[nombre] ??= []);
    const consulta = (filtros: ((f: Fila) => boolean)[], patch?: Fila) => {
      const correr = () => {
        if (base.falla(nombre, patch ? "update" : "select", patch))
          return { data: null, error: { message: "base caída" } };
        const halladas = filas().filter((f) => filtros.every((p) => p(f)));
        if (patch) {
          const rc = patch.revenuecat_app_user_id;
          if (rc && filas().some((f) => f.revenuecat_app_user_id === rc && !halladas.includes(f)))
            return { data: null, error: { message: "duplicate key", code: "23505" } };
          halladas.forEach((f) => Object.assign(f, patch));
        }
        return { data: halladas.map((f) => ({ ...f })), error: null };
      };
      const con = (p: (f: Fila) => boolean) => consulta([...filtros, p], patch);
      return {
        eq: (c: string, v: unknown) => con((f) => f[c] === v),
        neq: (c: string, v: unknown) => con((f) => f[c] !== v),
        in: (c: string, v: unknown[]) => con((f) => v.includes(f[c])),
        not: (c: string) => con((f) => f[c] != null),
        lte: (c: string, v: string) => con((f) => String(f[c] ?? "") <= v),
        maybeSingle: async () => {
          const r = correr();
          return { data: r.data?.[0] ?? null, error: r.error };
        },
        then: (ok: (v: unknown) => unknown) => Promise.resolve(correr()).then(ok),
      };
    };
    return {
      select: () => consulta([]),
      update: (patch: Fila) => consulta([], patch),
      upsert: (fila: Fila) => ({
        select: async () => {
          if (filas().some((f) => f.event_id === fila.event_id && f.provider === fila.provider))
            return { data: [], error: null };
          filas().push(fila);
          return { data: [fila], error: null };
        },
      }),
    };
  },
};

export const PERFIL_VACIO: Fila = {
  plan: "ninguno",
  plan_pending: null,
  plan_effective_at: null,
  period_end: null,
  trial_ends_at: null,
  stripe_customer_id: null,
  stripe_subscription_id: null,
  store_subscription_active: false,
  store_platform: null,
  store_product_id: null,
  store_product_pending: null,
  store_period_end: null,
  revenuecat_app_user_id: null,
};
