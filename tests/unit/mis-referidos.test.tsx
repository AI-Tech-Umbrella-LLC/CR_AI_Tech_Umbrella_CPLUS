/**
 * Panel «Mis referidos» (D6): la lista de quienes invitó el usuario.
 *
 *  1. `getMyReferralsList()`: llama a la RPC con la sesión del usuario, tipa la lista, pasa la
 *     fecha a la zona del usuario y, si la RPC falla, devuelve lista vacía con un aviso.
 *  2. `MisReferidos`: 0, 1 y varios referidos; nunca un correo completo ni un id en el HTML;
 *     ni precios ni descuentos.
 *  3. `getMyReferral()`: el contador de la tarjeta no cuenta los anulados, como la lista.
 *  4. La migración más nueva que define `my_referrals()`: sin anulados, `active` con estado
 *     vigente, y la misma guarda de permisos (SECURITY DEFINER, search_path vacío, sin anon).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";

const st = vi.hoisted(() => ({
  user: { id: "u-referente" } as { id: string } | null,
  rows: [] as Record<string, unknown>[] | null,
  error: null as { message: string } | null,
  rpcCalls: [] as string[],
  warn: vi.fn(),
  /** La tabla `referrals` falsa: el builder de abajo le aplica los `eq`/`neq` de verdad. */
  referrals: [] as { referrer_user_id: string; status: string }[],
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/auth/session", () => ({
  getUser: async () => st.user,
  isSupabaseConfigured: () => true,
}));
vi.mock("@/lib/logger", () => ({ logger: { warn: st.warn, info: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: (tabla: string) => {
      const filtros: ((f: Record<string, unknown>) => boolean)[] = [];
      const filas = (): Record<string, unknown>[] =>
        (tabla === "referrals"
          ? st.referrals
          : tabla === "profiles"
            ? [{ id: st.user?.id, referral_code: "ABCD2345" }]
            : []
        ).filter((f) => filtros.every((ok) => ok(f)));
      const q = {
        select: () => q,
        eq: (col: string, v: unknown) => (filtros.push((f) => f[col] === v), q),
        neq: (col: string, v: unknown) => (filtros.push((f) => f[col] !== v), q),
        maybeSingle: async () => ({ data: filas()[0] ?? null, error: null }),
        // `select(..., { head: true, count: "exact" })` se espera directamente.
        then: (ok: (r: { count: number; error: null }) => unknown) =>
          Promise.resolve({ count: filas().length, error: null }).then(ok),
      };
      return q;
    },
    rpc: async (fn: string) => {
      st.rpcCalls.push(fn);
      return { data: st.rows, error: st.error };
    },
  }),
}));
// Nunca service-role: si el servicio lo usara, el test lo nota.
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => {
    throw new Error("la lista de referidos no usa service-role");
  },
}));
vi.mock("@/lib/time/user-time", async () => {
  const core = await import("@/lib/time/user-time-core");
  return { ymdInTz: core.ymdInTz, resolveUserTz: async () => "America/Costa_Rica" };
});
// HelpTip pinta su texto solo al abrirse: acá un marcador que lo expone.
vi.mock("@/components/shared/help-tip", () => ({
  HelpTip: ({ text, label }: { text: string; label: string }) => (
    <span data-helptip={text} aria-label={label}>
      ?
    </span>
  ),
}));

const { getMyReferral, getMyReferralsList } = await import("@/lib/referrals/service");
const { MisReferidos } = await import("@/components/referrals/mis-referidos");

type Fila = Awaited<ReturnType<typeof getMyReferralsList>>[number];

const ANA: Fila = {
  firstName: "Ana",
  emailMasked: "a••••@correo.com",
  referredOn: "2026-12-01",
  plan: "essplus",
  active: true,
};

beforeEach(() => {
  st.user = { id: "u-referente" };
  st.rows = [];
  st.error = null;
  st.rpcCalls = [];
  st.referrals = [];
  st.warn.mockClear();
});

describe("getMyReferralsList()", () => {
  it("llama a my_referrals con la sesión y tipa la lista", async () => {
    st.rows = [
      {
        first_name: "Ana",
        email_masked: "a••••@correo.com",
        // 03:00 UTC del 2 de dic = 21:00 del 1 de dic en Costa Rica.
        referred_at: "2026-12-02T03:00:00Z",
        plan: "essplus",
        active: true,
      },
      {
        first_name: null,
        email_masked: null,
        referred_at: "2026-11-15T18:00:00Z",
        plan: "plan_que_no_existe",
        active: false,
      },
    ];
    const lista = await getMyReferralsList();
    expect(st.rpcCalls).toEqual(["my_referrals"]);
    expect(lista).toEqual([
      ANA,
      {
        firstName: null,
        emailMasked: null,
        referredOn: "2026-11-15",
        plan: "ninguno",
        active: false,
      },
    ]);
  });

  it("sin sesión no consulta y devuelve lista vacía", async () => {
    st.user = null;
    expect(await getMyReferralsList()).toEqual([]);
    expect(st.rpcCalls).toEqual([]);
  });

  it("si la RPC falla: lista vacía y un aviso, sin lanzar", async () => {
    st.error = { message: "function public.my_referrals() does not exist" };
    await expect(getMyReferralsList()).resolves.toEqual([]);
    expect(st.warn).toHaveBeenCalledWith("lectura de la lista de referidos fallida", {
      message: expect.any(String),
    });
  });

  it("no deja pasar campos que la RPC no promete (ni id ni correo completo)", async () => {
    st.rows = [
      {
        first_name: "Ana",
        email_masked: "a••••@correo.com",
        referred_at: "2026-12-02T03:00:00Z",
        plan: "essplus",
        active: true,
        id: "11111111-2222-3333-4444-555555555555",
        email: "ana.completa@correo.com",
      },
    ];
    const lista = await getMyReferralsList();
    expect(Object.keys(lista[0]!).sort()).toEqual(
      ["active", "emailMasked", "firstName", "plan", "referredOn"].sort(),
    );
    const html = renderToStaticMarkup(<MisReferidos items={lista} />);
    expect(html).not.toContain("ana.completa@correo.com");
    expect(html).not.toContain("11111111-2222-3333-4444-555555555555");
  });
});

describe("getMyReferral() · el contador de la tarjeta", () => {
  it("no cuenta los anulados: dice lo mismo que la lista", async () => {
    st.referrals = [
      { referrer_user_id: "u-referente", status: "registrado" },
      { referrer_user_id: "u-referente", status: "activo" },
      { referrer_user_id: "u-referente", status: "anulado" },
      { referrer_user_id: "otra-persona", status: "activo" },
    ];
    expect(await getMyReferral()).toEqual({ code: "ABCD2345", count: 2 });
  });

  it("con todos anulados, cero", async () => {
    st.referrals = [{ referrer_user_id: "u-referente", status: "anulado" }];
    expect(await getMyReferral()).toEqual({ code: "ABCD2345", count: 0 });
  });
});

describe("<MisReferidos>", () => {
  it("con cero referidos no pinta nada", () => {
    expect(renderToStaticMarkup(<MisReferidos items={[]} />)).toBe("");
    expect(renderToStaticMarkup(<MisReferidos items={[]} skin="mobile" />)).toBe("");
  });

  it("con uno: nombre, correo enmascarado, fecha, plan y estado", () => {
    const html = renderToStaticMarkup(<MisReferidos items={[ANA]} />);
    expect(html).toContain("Mis referidos");
    expect(html).toContain("<b>Ana</b>");
    expect(html).toContain("a••••@correo.com");
    expect(html).toContain("Entró el 1 dic 2026");
    expect(html).toContain("Essential+");
    expect(html).toContain(">Activa<");
    expect(html.match(/<li /g)).toHaveLength(1);
    // La explicación de «activa» va en el «?», no en un párrafo.
    expect(html).toContain('aria-label="Qué significa «activa»"');
    expect(html).not.toContain("<p");
  });

  it("con varios: una fila por persona, «Sin nombre» e «Inactiva» donde corresponde", () => {
    const html = renderToStaticMarkup(
      <MisReferidos
        skin="mobile"
        items={[
          ANA,
          {
            firstName: null,
            emailMasked: null,
            referredOn: "2026-11-15",
            plan: "ninguno",
            active: false,
          },
          { ...ANA, firstName: "Luis", emailMasked: "l••••@x.com", plan: "progrupo" },
        ]}
      />,
    );
    expect(html.match(/<li /g)).toHaveLength(3);
    expect(html).toContain("ref-list-m");
    expect(html).toContain("Sin nombre");
    expect(html).toContain("Sin plan");
    expect(html).toContain(">Inactiva<");
    expect(html).toContain("Pro");
  });

  it("nunca un correo completo, un id, un precio ni un descuento (Apple 3.1.1)", () => {
    const html = renderToStaticMarkup(
      <MisReferidos items={[ANA, { ...ANA, plan: "wealth" }, { ...ANA, plan: "ess" }]} />,
    );
    // Todo correo que aparezca está enmascarado.
    for (const [correo] of html.matchAll(/[^\s<>"]+@[^\s<>"]+/g)) {
      expect(correo).toMatch(/^.••••@/);
    }
    expect(html).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/i);
    expect(html).not.toMatch(/\$|USD|precio|descuento|gratis|%/i);
  });
});

/* ── La migración ───────────────────────────────────────────────────────────────────────── */

const DIR = join(process.cwd(), "supabase", "migrations");

function ultimaDefinicion(): { archivo: string; sql: string } {
  let ultima: { archivo: string; sql: string } | null = null;
  for (const archivo of readdirSync(DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const sql = readFileSync(join(DIR, archivo), "utf8");
    if (/create\s+or\s+replace\s+function\s+public\.my_referrals\s*\(/i.test(sql)) {
      ultima = { archivo, sql };
    }
  }
  if (!ultima) throw new Error("ninguna migración define public.my_referrals");
  return ultima;
}

const { archivo, sql } = ultimaDefinicion();
const cuerpo = sql.slice(sql.indexOf("as $$"), sql.indexOf("$$;"));

describe(`my_referrals() vigente (${archivo})`, () => {
  it("es una migración nueva: la 20261221000003 ya aplicada no se reescribe", () => {
    expect(archivo > "20261221000003_my_referrals.sql").toBe(true);
  });

  it("no devuelve los referidos anulados", () => {
    expect(cuerpo).toMatch(
      /where\s+r\.referrer_user_id\s*=\s*auth\.uid\(\)\s+and\s+r\.status\s*<>\s*'anulado'/i,
    );
  });

  it("active = plan pago y referido vigente ('registrado' o 'activo')", () => {
    const m =
      /\(\s*(coalesce\(p\.plan,\s*'ninguno'\)\s*<>\s*'ninguno'[\s\S]*?)\)\s+as\s+active/i.exec(
        cuerpo,
      );
    expect(m, "no se encontró la expresión de `active`").not.toBeNull();
    expect(m![1]).toMatch(/and\s+r\.status\s+in\s*\(\s*'registrado',\s*'activo'\s*\)/i);
  });

  it("SECURITY DEFINER con search_path vacío y sin EXECUTE para anon", () => {
    expect(sql).toMatch(/security\s+definer/i);
    expect(sql).toMatch(/set\s+search_path\s*=\s*''/i);
    expect(sql).toMatch(/revoke\s+all\s+on\s+function\s+public\.my_referrals\(\)\s+from\s+anon/i);
    expect(sql).toMatch(/revoke\s+all\s+on\s+function\s+public\.my_referrals\(\)\s+from\s+public/i);
    expect(sql).not.toMatch(/grant\s+execute[^;]*\banon\b/i);
  });

  it("las mismas columnas, el correo enmascarado en SQL y nunca el id", () => {
    const columnas = sql.slice(sql.indexOf("returns table"), sql.indexOf(")\nlanguage"));
    expect(columnas).toMatch(
      /first_name text,\s*email_masked text,\s*referred_at timestamptz,\s*plan text,\s*active boolean/,
    );
    expect(columnas).not.toMatch(/\bid\b/i);
    expect(cuerpo).toMatch(/left\(u\.email,\s*1\)\s*\|\|\s*'••••'/);
    expect(cuerpo).not.toMatch(/,\s*u\.email\s*(as|,|\n)/i);
  });
});
