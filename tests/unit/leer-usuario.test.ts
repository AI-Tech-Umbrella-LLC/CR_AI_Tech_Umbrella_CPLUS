import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { leerUsuario } from "@/lib/auth/leer-usuario";

/**
 * Con el cliente REAL de Supabase y un `fetch` de mentira: lo que importa es cómo clasifica la
 * librería cada falla, y un doble de `getUser` lo daría por supuesto.
 */
const USUARIO = { id: "u-1", aud: "authenticated", app_metadata: {}, user_metadata: {} };

function json(status: number, cuerpo: unknown): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function clienteCon(respuestas: Array<() => Response>, conSesion = true) {
  const pedidos = vi.fn(async () => {
    const siguiente = respuestas.shift();
    if (!siguiente) throw new Error("pedido de más");
    return siguiente();
  });
  const sesion = JSON.stringify({
    access_token: "a.b.c",
    refresh_token: "r",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: USUARIO,
  });
  const guardado = new Map<string, string>(conSesion ? [["sesion", sesion]] : []);
  const db = createClient("http://auth.prueba", "anon", {
    global: { fetch: pedidos as unknown as typeof fetch },
    auth: {
      storageKey: "sesion",
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: (k) => guardado.get(k) ?? null,
        setItem: (k, v) => void guardado.set(k, v),
        removeItem: (k) => void guardado.delete(k),
      },
    },
  });
  return { auth: db.auth, pedidos };
}

/** Los tres reintentos de siempre, sin hacer esperar a la prueba. */
const SIN_ESPERA = [0, 0, 0];

const ok = () => json(200, USUARIO);
const caido = () => json(503, { msg: "no disponible" });
const cortado = () => {
  throw new TypeError("fetch failed");
};

describe("leerUsuario", () => {
  let aviso: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.stubGlobal("WebSocket", class {});
    aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("con sesión buena pregunta una sola vez", async () => {
    const { auth, pedidos } = clienteCon([ok]);
    expect((await leerUsuario(auth, SIN_ESPERA))?.id).toBe("u-1");
    expect(pedidos).toHaveBeenCalledTimes(1);
    expect(aviso).not.toHaveBeenCalled();
  });

  it.each([
    ["503", caido],
    ["500", () => json(500, { error_code: "unexpected_failure", msg: "sin base" })],
    ["respuesta ilegible", () => new Response("<html>", { status: 400 })],
    ["red cortada", cortado],
    ["429", () => json(429, { code: "over_request_rate_limit", msg: "esperá" })],
  ])("ante una falla pasajera (%s) reintenta y conserva la sesión", async (_n, falla) => {
    const { auth, pedidos } = clienteCon([falla, ok]);
    expect((await leerUsuario(auth, SIN_ESPERA))?.id).toBe("u-1");
    expect(pedidos).toHaveBeenCalledTimes(2);
  });

  it("insiste hasta tres veces: si la última contesta, conserva la sesión", async () => {
    const { auth, pedidos } = clienteCon([caido, cortado, caido, ok]);
    expect((await leerUsuario(auth, SIN_ESPERA))?.id).toBe("u-1");
    expect(pedidos).toHaveBeenCalledTimes(4);
  });

  it("si nunca contesta se rinde: null, sin dejar pasar a nadie", async () => {
    const { auth, pedidos } = clienteCon([caido, caido, caido, caido]);
    expect(await leerUsuario(auth, SIN_ESPERA)).toBeNull();
    expect(pedidos).toHaveBeenCalledTimes(4);
  });

  it("si al reintentar Auth dice que la sesión no vale, deja de insistir", async () => {
    const revocada = () => json(403, { error_code: "session_not_found", msg: "no existe" });
    const { auth, pedidos } = clienteCon([caido, revocada]);
    expect(await leerUsuario(auth, SIN_ESPERA)).toBeNull();
    expect(pedidos).toHaveBeenCalledTimes(2);
  });

  it("las esperas de verdad aguantan un corte de 1,2 segundos", async () => {
    vi.useFakeTimers();
    try {
      const inicio = Date.now();
      const segunReloj = () => (Date.now() - inicio < 1200 ? caido() : ok());
      const { auth } = clienteCon([segunReloj, segunReloj, segunReloj, segunReloj]);
      const lectura = leerUsuario(auth);
      await vi.advanceTimersByTimeAsync(1500);
      expect((await lectura)?.id).toBe("u-1");
    } finally {
      vi.useRealTimers();
    }
  });

  it("una sesión revocada o un token malo se respetan a la primera", async () => {
    for (const r of [
      () => json(403, { error_code: "session_not_found", msg: "no existe" }),
      () => json(403, { error_code: "bad_jwt", msg: "token malo" }),
    ]) {
      const { auth, pedidos } = clienteCon([r]);
      expect(await leerUsuario(auth, SIN_ESPERA)).toBeNull();
      expect(pedidos).toHaveBeenCalledTimes(1);
    }
  });

  it("sin sesión no pregunta ni deja aviso", async () => {
    const { auth, pedidos } = clienteCon([], false);
    expect(await leerUsuario(auth, SIN_ESPERA)).toBeNull();
    expect(pedidos).not.toHaveBeenCalled();
    expect(aviso).not.toHaveBeenCalled();
  });

  it("el aviso no lleva datos de la persona", async () => {
    const { auth } = clienteCon([caido, ok]);
    await leerUsuario(auth, SIN_ESPERA);
    const texto = aviso.mock.calls.flat().join(" ");
    expect(texto).toContain("AuthRetryableFetchError 503");
    expect(texto).not.toMatch(/u-1|a\.b\.c/);
  });
});
