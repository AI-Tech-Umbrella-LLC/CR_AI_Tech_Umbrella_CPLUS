/**
 * Cliente de push del teléfono (`src/lib/capacitor/push.ts`), con el plugin simulado y sin red.
 * Lo que hay que demostrar: que sin bandera o sin plugin no se toca nada; que el listener del token
 * está puesto antes de `register()` (en iOS el evento no se guarda); que el estado se guarda recién
 * con el `ok` del servidor; que un "granted" sin estado no registra (Android 12 o anterior); y que
 * salir, o entrar con otra cuenta, deja el teléfono dado de baja.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const acciones = vi.hoisted(() => ({
  registrarDispositivoAction: vi.fn(),
  olvidarDispositivoAction: vi.fn(),
}));
vi.mock("@/lib/push/actions", () => acciones);

import {
  CLAVE_PUSH,
  activarPush,
  desactivarPush,
  estadoDelTelefono,
  leerEstadoPush,
  pushDisponible,
  refrescarPush,
} from "../../src/lib/capacitor/push";

/** Un token con forma de token (lo que valida el servidor), inventado. */
const TOKEN = "t".repeat(64);
const OTRO_TOKEN = "u".repeat(64);

type Permiso = "prompt" | "granted" | "denied";

/** El plugin simulado: anota cada llamada en orden y entrega el token como lo haría el nativo. */
function crearPlugin(
  o: {
    permiso?: Permiso;
    alPedir?: Permiso;
    token?: string | null;
    registrarCae?: boolean;
  } = {},
) {
  const orden: string[] = [];
  const oyentes = new Map<string, Set<(e: unknown) => void>>();
  let permiso: Permiso = o.permiso ?? "prompt";
  const plugin = {
    checkPermissions: vi.fn(async () => ({ receive: permiso })),
    requestPermissions: vi.fn(async () => {
      orden.push("requestPermissions");
      permiso = o.alPedir ?? "granted";
      return { receive: permiso };
    }),
    createChannel: vi.fn(async () => {
      orden.push("createChannel");
    }),
    register: vi.fn(async () => {
      orden.push("register");
      if (o.registrarCae) throw new Error("sin google-services.json");
      const token = o.token === undefined ? TOKEN : o.token;
      // Como en iOS: si nadie escucha en este momento, el token se pierde.
      if (token) for (const f of oyentes.get("registration") ?? []) f({ value: token });
    }),
    unregister: vi.fn(async () => {
      orden.push("unregister");
    }),
    addListener: vi.fn(async (evento: string, f: (e: unknown) => void) => {
      orden.push(`listener:${evento}`);
      if (!oyentes.has(evento)) oyentes.set(evento, new Set());
      oyentes.get(evento)!.add(f);
      return {
        remove: async () => {
          oyentes.get(evento)?.delete(f);
        },
      };
    }),
  };
  const vivos = () => [...oyentes.values()].reduce((n, s) => n + s.size, 0);
  return { plugin, orden, vivos };
}

function instalar(plugin: unknown, plataforma: "ios" | "android" = "ios") {
  vi.stubGlobal("window", {
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => plataforma,
      isPluginAvailable: (n: string) => n === "PushNotifications" && plugin != null,
      Plugins: plugin ? { PushNotifications: plugin } : {},
    },
  });
}

function almacenamiento() {
  const datos = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  });
  return datos;
}

let datos: Map<string, string>;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_PUSH", "1");
  datos = almacenamiento();
  acciones.registrarDispositivoAction.mockReset().mockResolvedValue({ ok: true });
  acciones.olvidarDispositivoAction.mockReset().mockResolvedValue({ ok: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sin bandera o sin plugin, no se toca nada", () => {
  it("bandera apagada: ni el permiso, ni el servidor", async () => {
    vi.stubEnv("NEXT_PUBLIC_PUSH", "");
    const { plugin } = crearPlugin({ permiso: "granted" });
    instalar(plugin);
    datos.set(CLAVE_PUSH, JSON.stringify({ userId: "a", token: TOKEN }));

    expect(pushDisponible()).toBeNull();
    expect(await activarPush("a")).toBe("fallo");
    await refrescarPush("a");
    await desactivarPush();

    expect(plugin.checkPermissions).not.toHaveBeenCalled();
    expect(plugin.unregister).not.toHaveBeenCalled();
    expect(acciones.registrarDispositivoAction).not.toHaveBeenCalled();
    expect(acciones.olvidarDispositivoAction).not.toHaveBeenCalled();
  });

  it("un binario sin el plugin, o el navegador: no-op", async () => {
    instalar(null);
    expect(pushDisponible()).toBeNull();
    expect(await activarPush("a")).toBe("fallo");

    vi.stubGlobal("window", {});
    expect(pushDisponible()).toBeNull();
    await refrescarPush("a");
    expect(acciones.registrarDispositivoAction).not.toHaveBeenCalled();
  });
});

describe("activar", () => {
  it("pide el permiso, pone el listener ANTES de register y guarda el estado con el ok", async () => {
    const { plugin, orden, vivos } = crearPlugin();
    instalar(plugin);

    expect(await activarPush("a")).toBe("activo");
    expect(orden.indexOf("listener:registration")).toBeLessThan(orden.indexOf("register"));
    expect(acciones.registrarDispositivoAction).toHaveBeenCalledWith({
      plataforma: "ios",
      token: TOKEN,
    });
    expect(leerEstadoPush()).toEqual({ userId: "a", token: TOKEN });
    expect(plugin.createChannel).not.toHaveBeenCalled();
    expect(vivos()).toBe(0);
  });

  it("en Android crea el canal «ritmo» antes de registrar", async () => {
    const { plugin, orden } = crearPlugin();
    instalar(plugin, "android");

    expect(await activarPush("a")).toBe("activo");
    expect(plugin.createChannel).toHaveBeenCalledWith({
      id: "ritmo",
      name: "Recordatorios",
      importance: 3,
    });
    expect(orden.indexOf("createChannel")).toBeLessThan(orden.indexOf("register"));
    expect(acciones.registrarDispositivoAction).toHaveBeenCalledWith({
      plataforma: "android",
      token: TOKEN,
    });
  });

  it("permiso denegado: ni register ni servidor, y sin estado", async () => {
    const yaNegado = crearPlugin({ permiso: "denied" });
    instalar(yaNegado.plugin);
    expect(await activarPush("a")).toBe("denegado");
    expect(yaNegado.plugin.requestPermissions).not.toHaveBeenCalled();
    expect(yaNegado.plugin.register).not.toHaveBeenCalled();

    const diceQueNo = crearPlugin({ alPedir: "denied" });
    instalar(diceQueNo.plugin);
    expect(await activarPush("a")).toBe("denegado");
    expect(diceQueNo.plugin.register).not.toHaveBeenCalled();
    expect(acciones.registrarDispositivoAction).not.toHaveBeenCalled();
    expect(leerEstadoPush()).toBeNull();
  });

  it("el servidor no lo guarda: fallo y sin estado", async () => {
    acciones.registrarDispositivoAction.mockResolvedValue({ ok: false });
    const { plugin } = crearPlugin();
    instalar(plugin);
    expect(await activarPush("a")).toBe("fallo");
    expect(leerEstadoPush()).toBeNull();
  });

  it("register se cae (un binario sin google-services.json): fallo, sin lanzar", async () => {
    const { plugin, vivos } = crearPlugin({ registrarCae: true });
    instalar(plugin, "android");
    expect(await activarPush("a")).toBe("fallo");
    expect(vivos()).toBe(0);
    expect(acciones.registrarDispositivoAction).not.toHaveBeenCalled();
  });

  it("el token no llega nunca: a los 10 s es fallo y los listeners se retiran", async () => {
    vi.useFakeTimers();
    const { plugin, vivos } = crearPlugin({ token: null });
    instalar(plugin);
    const resultado = activarPush("a");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await resultado).toBe("fallo");
    expect(vivos()).toBe(0);
    expect(leerEstadoPush()).toBeNull();
  });

  it("dos llamadas seguidas comparten un solo registro", async () => {
    const { plugin } = crearPlugin({ permiso: "granted" });
    instalar(plugin);
    const [a, b] = await Promise.all([activarPush("a"), activarPush("a")]);
    expect([a, b]).toEqual(["activo", "activo"]);
    expect(plugin.register).toHaveBeenCalledTimes(1);
    expect(acciones.registrarDispositivoAction).toHaveBeenCalledTimes(1);
  });
});

describe("refrescar, al abrir la app", () => {
  it("Android 12 con «granted» y sin estado: no registra ni pregunta", async () => {
    const { plugin } = crearPlugin({ permiso: "granted" });
    instalar(plugin, "android");
    await refrescarPush("a");
    expect(plugin.register).not.toHaveBeenCalled();
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
    expect(acciones.registrarDispositivoAction).not.toHaveBeenCalled();
  });

  it("con el estado de esta cuenta y el permiso dado, vuelve a registrar el token nuevo", async () => {
    datos.set(CLAVE_PUSH, JSON.stringify({ userId: "a", token: OTRO_TOKEN }));
    const { plugin } = crearPlugin({ permiso: "granted" });
    instalar(plugin);
    await refrescarPush("a");
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
    expect(acciones.registrarDispositivoAction).toHaveBeenCalledWith({
      plataforma: "ios",
      token: TOKEN,
    });
    expect(leerEstadoPush()).toEqual({ userId: "a", token: TOKEN });
  });

  it("con el permiso retirado en los ajustes, lo desactiva: el servidor lo olvida y cae al correo", async () => {
    datos.set(CLAVE_PUSH, JSON.stringify({ userId: "a", token: TOKEN }));
    const { plugin } = crearPlugin({ permiso: "denied" });
    instalar(plugin);
    await refrescarPush("a");
    expect(plugin.register).not.toHaveBeenCalled();
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
    expect(acciones.olvidarDispositivoAction).toHaveBeenCalledWith(TOKEN);
    expect(plugin.unregister).toHaveBeenCalledTimes(1);
    expect(leerEstadoPush()).toBeNull();
  });

  it("cambio de cuenta: se da de baja y olvida el estado de la anterior", async () => {
    datos.set(CLAVE_PUSH, JSON.stringify({ userId: "a", token: TOKEN }));
    const { plugin } = crearPlugin({ permiso: "granted" });
    instalar(plugin);
    await refrescarPush("b");
    expect(plugin.unregister).toHaveBeenCalledTimes(1);
    expect(plugin.register).not.toHaveBeenCalled();
    expect(acciones.registrarDispositivoAction).not.toHaveBeenCalled();
    expect(leerEstadoPush()).toBeNull();
  });

  it("un estado ilegible cuenta como sin estado", async () => {
    datos.set(CLAVE_PUSH, "{no es json");
    const { plugin } = crearPlugin({ permiso: "granted" });
    instalar(plugin);
    await refrescarPush("a");
    expect(plugin.register).not.toHaveBeenCalled();
  });
});

describe("desactivar", () => {
  it("el servidor lo olvida, el teléfono se da de baja y se borra el estado", async () => {
    datos.set(CLAVE_PUSH, JSON.stringify({ userId: "a", token: TOKEN }));
    const { plugin } = crearPlugin({ permiso: "granted" });
    instalar(plugin);
    await desactivarPush();
    expect(acciones.olvidarDispositivoAction).toHaveBeenCalledWith(TOKEN);
    expect(plugin.unregister).toHaveBeenCalledTimes(1);
    expect(leerEstadoPush()).toBeNull();
  });

  it("con el servidor caído, igual se da de baja y borra", async () => {
    acciones.olvidarDispositivoAction.mockRejectedValue(new Error("caído"));
    datos.set(CLAVE_PUSH, JSON.stringify({ userId: "a", token: TOKEN }));
    const { plugin } = crearPlugin({ permiso: "granted" });
    instalar(plugin);
    await desactivarPush();
    expect(plugin.unregister).toHaveBeenCalledTimes(1);
    expect(leerEstadoPush()).toBeNull();
  });

  it("con el servidor colgado, no demora más de 3 s", async () => {
    vi.useFakeTimers();
    acciones.olvidarDispositivoAction.mockReturnValue(new Promise(() => {}));
    datos.set(CLAVE_PUSH, JSON.stringify({ userId: "a", token: TOKEN }));
    const { plugin } = crearPlugin({ permiso: "granted" });
    instalar(plugin);
    let termino = false;
    const salida = desactivarPush().then(() => {
      termino = true;
    });
    await vi.advanceTimersByTimeAsync(2_999);
    expect(termino).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await salida;
    expect(termino).toBe(true);
    expect(leerEstadoPush()).toBeNull();
  });

  it("olvidar en el servidor y darse de baja van en paralelo: el servidor lento no demora la baja", async () => {
    vi.useFakeTimers();
    acciones.olvidarDispositivoAction.mockReturnValue(new Promise(() => {}));
    datos.set(CLAVE_PUSH, JSON.stringify({ userId: "a", token: TOKEN }));
    const { plugin } = crearPlugin({ permiso: "granted" });
    instalar(plugin);
    const salida = desactivarPush();
    await vi.advanceTimersByTimeAsync(0);
    expect(acciones.olvidarDispositivoAction).toHaveBeenCalledWith(TOKEN);
    expect(plugin.unregister).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3_000);
    await salida;
  });

  it("un registro en vuelo que el servidor guarda después de apagar: no vuelve el estado y se olvida", async () => {
    let responder: (r: { ok: boolean }) => void = () => {};
    acciones.registrarDispositivoAction.mockReturnValue(
      new Promise((r) => {
        responder = r;
      }),
    );
    const { plugin } = crearPlugin({ permiso: "granted" });
    instalar(plugin);
    const activacion = activarPush("a");
    await vi.waitFor(() => expect(acciones.registrarDispositivoAction).toHaveBeenCalled());
    // Sin estado todavía: apagar (o salir) solo deja sin valor el registro en vuelo.
    await desactivarPush();
    responder({ ok: true });
    expect(await activacion).toBe("fallo");
    expect(leerEstadoPush()).toBeNull();
    expect(acciones.olvidarDispositivoAction).toHaveBeenCalledWith(TOKEN);
  });

  it("apagar antes de que llegue el token: el servidor ni se entera, y el próximo «sí» registra de nuevo", async () => {
    let soltarToken: () => void = () => {};
    const { plugin } = crearPlugin({ permiso: "granted" });
    const registrarOriginal = plugin.register.getMockImplementation()!;
    plugin.register.mockImplementationOnce(
      () =>
        new Promise<void>((r) => {
          soltarToken = () => void registrarOriginal().then(r);
        }),
    );
    instalar(plugin);
    const primera = activarPush("a");
    await vi.waitFor(() => expect(plugin.register).toHaveBeenCalledTimes(1));
    await desactivarPush();
    soltarToken();
    expect(await primera).toBe("fallo");
    expect(acciones.registrarDispositivoAction).not.toHaveBeenCalled();
    expect(leerEstadoPush()).toBeNull();

    expect(await activarPush("a")).toBe("activo");
    expect(plugin.register).toHaveBeenCalledTimes(2);
    expect(leerEstadoPush()).toEqual({ userId: "a", token: TOKEN });
  });

  it("sin estado no llama a nada", async () => {
    const { plugin } = crearPlugin({ permiso: "granted" });
    instalar(plugin);
    await desactivarPush();
    expect(plugin.unregister).not.toHaveBeenCalled();
    expect(acciones.olvidarDispositivoAction).not.toHaveBeenCalled();
  });
});

describe("estado de este teléfono", () => {
  it("activo solo con el estado de esta cuenta y el permiso dado", async () => {
    const { plugin } = crearPlugin({ permiso: "granted" });
    instalar(plugin);
    expect(await estadoDelTelefono("a")).toBe("apagado");
    datos.set(CLAVE_PUSH, JSON.stringify({ userId: "a", token: TOKEN }));
    expect(await estadoDelTelefono("a")).toBe("activo");
    expect(await estadoDelTelefono("b")).toBe("apagado");
    // Sin saber la cuenta, vale el estado guardado.
    expect(await estadoDelTelefono(null)).toBe("activo");
  });

  it("denegado cuando el sistema lo niega", async () => {
    const { plugin } = crearPlugin({ permiso: "denied" });
    instalar(plugin);
    expect(await estadoDelTelefono("a")).toBe("denegado");
  });
});
