/**
 * Si la persona se va antes de que la página termine de cargar, Next pasa toda la petición a la fase
 * «after» y desde ahí `cookies()` lanza. Lo que quedaba por leer o escribir tiene que seguir con las
 * cookies que la petición ya leyó: el aporte del mes subía la posición y se quedaba sin su gasto.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ cerrada: false, memo: new Map<unknown, unknown>() }));

vi.mock("server-only", () => ({}));
// `cache` de React solo guarda dentro de un render del servidor: acá, un render por prueba.
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache:
    (f: (...a: unknown[]) => unknown) =>
    (...a: unknown[]) => {
      if (a.length > 0) return f(...a);
      if (!h.memo.has(f)) h.memo.set(f, f());
      return h.memo.get(f);
    },
}));
vi.mock("next/headers", () => ({
  cookies: () => {
    if (h.cerrada) throw new Error("Route /m/x used `cookies()` inside `after()` while rendering.");
    const guardadas: Record<string, string> = {
      ca_display_currency: "USD",
      tz: "America/Costa_Rica",
    };
    return Promise.resolve({
      get: (n: string) => (n in guardadas ? { value: guardadas[n] } : undefined),
      getAll: () => Object.entries(guardadas).map(([name, value]) => ({ name, value })),
      set: () => {},
    });
  },
}));
const clientes = vi.hoisted(() => [] as { cookies: { getAll: () => { name: string }[] } }[]);
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_u: string, _k: string, o: (typeof clientes)[number]) => {
    clientes.push(o);
    return { ok: true };
  },
}));

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { knownUserTz } from "@/lib/time/user-time";
import { monedaDelSwitch } from "@/modules/financial-base/services/base-service";

beforeEach(() => {
  h.cerrada = false;
  h.memo.clear();
  clientes.length = 0;
});

describe("con la conexión cortada a mitad de la carga", () => {
  beforeEach(async () => {
    await createSupabaseServerClient(); // el layout ya leyó la sesión
    h.cerrada = true;
  });

  it("el cliente de Supabase sigue teniendo la sesión", async () => {
    await expect(createSupabaseServerClient()).resolves.toEqual({ ok: true });
    expect(clientes[1]!.cookies.getAll().map((c) => c.name)).toContain("tz");
  });

  it("la moneda elegida y la zona horaria siguen siendo las de la persona", async () => {
    expect(await monedaDelSwitch()).toBe("USD");
    expect(await knownUserTz()).toBe("America/Costa_Rica");
  });
});

it("sin petición, `cookies()` sigue lanzando como siempre", async () => {
  h.cerrada = true;
  await expect(createSupabaseServerClient()).rejects.toThrow("cookies()");
});
