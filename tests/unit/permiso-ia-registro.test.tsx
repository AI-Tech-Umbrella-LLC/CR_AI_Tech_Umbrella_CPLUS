/**
 * El permiso de la IA alrededor del candado: qué se guarda, qué hace cada puerta sin permiso y qué
 * dice la pantalla. El candado mismo está en `permiso-ia-candado.test.ts`.
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  estado: "sin_decidir" as string,
  inserts: [] as { tabla: string; fila: Record<string, unknown> }[],
  errorAlGuardar: null as string | null,
  leidas: [] as string[],
  enviado: vi.fn(),
  contexto: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => ({ id: "ana" }),
  requireUser: async () => ({ id: "ana" }),
}));
function base() {
  return {
    from: (tabla: string) => {
      h.leidas.push(tabla);
      const permiso =
        h.estado === "sin_decidir"
          ? null
          : { decision: h.estado, version: "2026-12-27", created_at: "2026-12-27T05:00:00Z" };
      const q: Record<string, unknown> = {
        insert: async (fila: Record<string, unknown>) => {
          h.inserts.push({ tabla, fila });
          return { error: h.errorAlGuardar ? { message: h.errorAlGuardar } : null };
        },
        maybeSingle: async () => ({ data: tabla === "ai_consents" ? permiso : null, error: null }),
        then: (r: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(r),
      };
      for (const m of ["select", "eq", "gte", "order", "limit", "in", "not"]) q[m] = () => q;
      return q;
    },
  };
}
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => base() }));
vi.mock("@/lib/revalidation/rutas-espejo", () => ({ revalidarRuta: () => {} }));
vi.mock("@/lib/ai/providers/gemini", () => ({
  createGeminiProvider: () => ({ chat: h.enviado, vision: h.enviado }),
  embedTexts: h.enviado,
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: async () => ({ ok: true }),
  clientIp: () => "ip",
  RATE_LIMITS: {},
}));
vi.mock("@/lib/security/cors", () => ({ assertTrustedOrigin: () => true, corsHeaders: () => ({}) }));
vi.mock("@/lib/ai/usage", () => ({ assertTokenBudget: async () => {}, recordUsage: async () => {} }));
vi.mock("@/lib/ai/context-engine", () => ({
  buildFinancialContext: h.contexto,
  FULL_CONTEXT_SCOPE: {},
}));

import { PermisoIA } from "@/components/ai/permiso-ia/permiso-ia";
import { extractMemoryForUser } from "@/lib/ai/memory-extraction";
import { decidirPermisoIAAction, estadoPermisoIAAction } from "@/lib/ai/permiso/actions";
import { NOTA_DEL_HOGAR, notaDelPermiso, permisoDeFila, PERMISO_IA_VERSION } from "@/lib/ai/permiso/version";

beforeEach(() => {
  h.estado = "sin_decidir";
  h.inserts = [];
  h.errorAlGuardar = null;
  h.leidas = [];
  h.enviado.mockReset();
  h.contexto.mockReset();
});

describe("qué se guarda", () => {
  it.each(["permitido", "rechazado", "retirado"] as const)(
    "«%s» es una fila nueva de su dueño, con la versión del texto",
    async (decision) => {
      expect(await decidirPermisoIAAction(decision, PERMISO_IA_VERSION)).toEqual({ ok: true });
      expect(h.inserts).toEqual([
        {
          tabla: "ai_consents",
          fila: { user_id: "ana", decision, version: PERMISO_IA_VERSION },
        },
      ]);
    },
  );

  it("permitir un texto que ya cambió no vale; retirarlo, siempre", async () => {
    expect((await decidirPermisoIAAction("permitido", "2020-01-01")).ok).toBe(false);
    expect(h.inserts).toEqual([]);
    expect((await decidirPermisoIAAction("retirado", "2020-01-01")).ok).toBe(true);
  });

  it("si la tabla no existe se dice, y no se da por permitido", async () => {
    h.errorAlGuardar = 'relation "public.ai_consents" does not exist';
    const r = await decidirPermisoIAAction("permitido", PERMISO_IA_VERSION);
    expect(r).toEqual({ ok: false, message: "No pudimos guardar tu decisión. Probá de nuevo." });
    expect(await estadoPermisoIAAction()).toBe("sin_decidir");
  });

  it("de la última fila al estado", () => {
    const f = (decision: string, version = PERMISO_IA_VERSION) =>
      permisoDeFila({ decision, version, created_at: "2026-12-27T05:00:00Z" }).estado;
    expect(permisoDeFila(null).estado).toBe("sin_decidir");
    expect(f("permitido")).toBe("permitido");
    // Un texto nuevo se vuelve a preguntar a quien había dicho que sí; a quien dijo que no, no.
    expect(f("permitido", "2020-01-01")).toBe("sin_decidir");
    expect(f("rechazado", "2020-01-01")).toBe("apagado");
    expect(f("retirado")).toBe("apagado");
  });

  it("la fecha es la que vivió la persona, en su zona", () => {
    const p = { estado: "permitido" as const, desde: "2026-12-27T05:00:00Z" };
    expect(notaDelPermiso(p, { zona: "America/Costa_Rica" })).toBe("Lo permitiste el 26 de diciembre de 2026.");
    expect(notaDelPermiso(p, { zona: "Europe/Madrid" })).toBe("Lo permitiste el 27 de diciembre de 2026.");
  });
});

it("apagado en un hogar compartido: dice que las finanzas comunes pueden salir por otra persona", () => {
  const apagado = { estado: "apagado" as const, desde: null };
  expect(notaDelPermiso(apagado)).not.toContain("hogar");
  expect(notaDelPermiso(apagado, { enHogar: true })).toContain(NOTA_DEL_HOGAR);
  expect(NOTA_DEL_HOGAR).toContain("también las tuyas aunque no la permitas");
});

describe("sin permiso, cada puerta se cierra antes de trabajar", () => {
  const pedir = (ruta: string, cuerpo: unknown) =>
    new Request(`https://x.test${ruta}`, { method: "POST", body: JSON.stringify(cuerpo) });
  const foto = { imageBase64: "x".repeat(20), mimeType: "image/png" };

  it.each([
    ["chat", () => import("@/app/api/assistant/chat/route"), { message: "¿Cómo voy?" }],
    ["scan-receipt", () => import("@/app/api/assistant/scan-receipt/route"), foto],
    ["scan-policy", () => import("@/app/api/assistant/scan-policy/route"), foto],
  ] as const)("%s responde 403 AI_CONSENT", async (ruta, modulo, cuerpo) => {
    const { POST } = await modulo();
    const res = await POST(pedir(`/api/assistant/${ruta}`, cuerpo));
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("AI_CONSENT");
    expect(h.enviado).not.toHaveBeenCalled();
    expect(h.contexto).not.toHaveBeenCalled();
  });

  it("el cron de memoria no lee la conversación de quien no permitió o lo retiró", async () => {
    for (const estado of ["sin_decidir", "rechazado", "retirado"]) {
      h.estado = estado;
      h.leidas = [];
      const r = await extractMemoryForUser("ana", { db: base() as never, userId: "ana" }, "2026-01-01");
      expect(r).toEqual({ extraidos: 0, dedupeados: 0, archivados: 0 });
      expect(h.leidas).toEqual(["ai_consents"]);
    }
    expect(h.enviado).not.toHaveBeenCalled();
  });
});

describe("la pantalla", () => {
  const html = (piel: "web" | "movil" | "mk") =>
    renderToStaticMarkup(<PermisoIA piel={piel} alDecidir={() => {}} />);

  it.each(["web", "movil", "mk"] as const)("%s: a quién, qué, y dos botones iguales", (piel) => {
    const h1 = html(piel);
    expect(h1).toContain("Gemini, la IA de Google");
    for (const dato of ["preguntas", "movimientos", "presupuesto", "deudas", "fotos", "nombre"])
      expect(h1).toContain(dato);
    expect(h1).toContain('href="/privacidad"');
    const botones = [...h1.matchAll(/<button[^>]*class="([^"]+)"[^>]*>([^<]+)</g)];
    expect(botones.map((b) => b[2])).toEqual(["Permitir", "Ahora no"]);
    expect(botones[0]![1]).toBe(botones[1]![1]);
    expect(h1).not.toMatch(/checkbox|checked|autofocus/i);
  });

  it("se carga aparte: nadie la importa de entrada", () => {
    for (const ruta of [
      "src/components/ai/assistant-conversation.tsx",
      "src/components/ai/coach-panel.tsx",
      "src/components/ai/permiso-ia/use-pedir-permiso-ia.tsx",
      "src/components/ai/permiso-ia/ajuste-permiso-ia.tsx",
      "src/app/(mobile)/m/components/v2/agregar-poliza-v2.tsx",
      "src/app/(mobile)/m/components/v2/permiso-ia-de-cuenta-v2.tsx",
      "src/app/(mobile)/m/(app)/perfil/permiso-ia-row.tsx",
    ])
      expect(readFileSync(ruta, "utf8"), ruta).not.toMatch(
        /import \{[^}]*\} from "[^"]*(permiso-ia\/|\.\/)(permiso-ia|hoja-permiso-ia)"/,
      );
  });

  it("no se pide al entrar a la app: ningún layout la monta", () => {
    for (const ruta of ["src/components/layout/app-shell.tsx", "src/app/(mobile)/m/layout.tsx"])
      expect(readFileSync(ruta, "utf8")).not.toMatch(/permiso-ia/);
  });
});
