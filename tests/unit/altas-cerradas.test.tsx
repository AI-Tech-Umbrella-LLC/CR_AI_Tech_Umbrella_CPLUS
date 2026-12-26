/**
 * Con las suscripciones cerradas, a una cuenta sin plan no se le vende nada. Y el correo de apertura
 * solo se promete si el pedido quedó guardado.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  previo: null as { id: number } | null,
  errorAlGuardar: null as { code?: string; message: string } | null,
  guardados: [] as unknown[],
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: () => {}, refresh: () => {} }),
}));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  getUser: async () => estado.user,
}));
vi.mock("@/lib/time/user-time", () => ({ userToday: async () => "2026-12-25" }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => {
    const q = {
      from: () => q,
      select: () => q,
      eq: () => q,
      limit: () => q,
      maybeSingle: async () => ({ data: estado.previo, error: null }),
    };
    return q;
  },
}));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: () => ({
      insert: async (fila: unknown) => {
        estado.guardados.push(fila);
        return { error: estado.errorAlGuardar };
      },
    }),
  }),
}));
vi.mock("@/app/(mobile)/m/lib/inicial-v2", () => ({ nombreDePilaDeLaCuenta: async () => "José" }));
vi.mock("@/app/(mobile)/m/lib/quien-paga", () => ({ quienPaga: async () => ({ tipo: "web" }) }));
vi.mock("@/app/(mobile)/m/components/mobile-header", () => ({ MobileHeader: () => null }));
vi.mock("@/app/(mobile)/m/components/cerrar-sesion-form", () => ({
  CerrarSesionForm: ({ children }: { children: React.ReactNode }) => <form>{children}</form>,
}));
vi.mock("@/app/(mobile)/m/(app)/sin-plan/usar-compra-de-tienda", () => ({
  useCompraDeTienda: () => ({ fase: "cargando", ofertas: [], ocupado: false }),
}));

import MobileSinPlan from "@/app/(mobile)/m/(app)/sin-plan/page";
import { altasAbiertas } from "@/lib/flags";
import { pedirAvisoDeAperturaAction } from "@/lib/planes/aviso-apertura-actions";

beforeEach(() => {
  estado.user = { id: "u1" };
  estado.previo = null;
  estado.errorAlGuardar = null;
  estado.guardados = [];
});
afterEach(() => vi.unstubAllEnvs());

describe("la bandera", () => {
  it("sin declarar está cerrado; abre solo con «1»", () => {
    for (const v of ["", "0", "true"]) {
      vi.stubEnv("NEXT_PUBLIC_ALTAS_ABIERTAS", v);
      expect(altasAbiertas(), v).toBe(false);
    }
    vi.stubEnv("NEXT_PUBLIC_ALTAS_ABIERTAS", "1");
    expect(altasAbiertas()).toBe(true);
  });
});

describe("/m/sin-plan con las suscripciones cerradas", () => {
  it("no muestra planes, precios ni nada que comprar", async () => {
    const html = renderToStaticMarkup(await MobileSinPlan());
    expect(html).toContain("Tu cuenta está lista, José. Nosotros, casi");
    expect(html).toContain("Avisame cuando abra");
    expect(html).toContain("Cerrar sesión");
    expect(html).toContain('href="/m/perfil"');
    expect(html).not.toMatch(/data-elegir-plan|USD|\$\d|suscri|ver planes|essential|esencial/i);
  });

  it("a quien ya lo pidió se le dice que quedó", async () => {
    estado.previo = { id: 1 };
    const html = renderToStaticMarkup(await MobileSinPlan());
    expect(html).toContain("Listo, te avisamos");
    expect(html).not.toContain("Avisame cuando abra");
  });

  it("abiertas, se elige el plan", async () => {
    vi.stubEnv("NEXT_PUBLIC_ALTAS_ABIERTAS", "1");
    expect(renderToStaticMarkup(await MobileSinPlan())).toContain("data-elegir-plan");
  });
});

describe("«Avisame cuando abra»", () => {
  it("guarda el pedido de quien tiene la sesión, sin contenido", async () => {
    expect(await pedirAvisoDeAperturaAction()).toEqual({ ok: true });
    expect(estado.guardados).toHaveLength(1);
    expect(estado.guardados[0]).toMatchObject({
      user_id: "u1",
      name: "apertura_pedida",
      local_day: "2026-12-25",
      props: {},
      once_key: "apertura",
    });
  });

  it("si no se pudo guardar, o no hay sesión, no promete nada", async () => {
    estado.errorAlGuardar = { message: "caída" };
    expect(await pedirAvisoDeAperturaAction()).toMatchObject({ ok: false });
    estado.errorAlGuardar = { code: "23505", message: "ya estaba" };
    expect(await pedirAvisoDeAperturaAction()).toMatchObject({ ok: true });
    estado.user = null;
    expect(await pedirAvisoDeAperturaAction()).toMatchObject({ ok: false });
  });
});
