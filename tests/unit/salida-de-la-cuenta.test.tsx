/**
 * Cerrar sesión lleva a `/m/login?salida=1` (antes, a `/m/login`). Lo que hay que demostrar: que en el
 * iPhone, en la web y en la app de Android que ya está en los teléfonos es lo mismo que antes —la misma
 * redirección, la misma pantalla y ninguna llamada nativa nueva—, y que solo la app de Android que lee
 * pagos por notificación hace algo más.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ signOut: vi.fn(async () => ({ error: null })) }));

// Sin DOM: los efectos se corren a mano, al pintar.
vi.mock("react", async (original) => {
  const real = await original<typeof import("react")>();
  return { ...real, useEffect: (efecto: () => void) => void efecto() };
});
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  RedirectType: { replace: "replace", push: "push" },
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { signOut: m.signOut } }),
}));
// Lo de adentro de la pantalla no cambia con este parámetro: basta con ver que es la misma.
vi.mock("../../src/app/(mobile)/m/components/v2/acceso-v2", () => ({
  AccesoV2: ({ next }: { next: string }) => <main data-entrada="v2" data-next={next} />,
}));
vi.mock("../../src/app/(mobile)/m/components/mobile-login-form", () => ({
  MobileLoginForm: () => <form data-entrada="anterior" />,
}));
vi.mock("../../src/app/(mobile)/m/components/mobile-google-button", () => ({
  MobileGoogleButton: () => null,
}));
vi.mock("../../src/app/(mobile)/m/components/mobile-apple-button", () => ({
  MobileAppleButton: () => null,
}));

import MobileLogin from "../../src/app/(mobile)/m/login/page";
import { signOutAction } from "@/lib/auth/actions";

const SALIDA = "/m/login?salida=1";
const pintar = async (params: { next?: string; salida?: string }) =>
  renderToStaticMarkup(await MobileLogin({ searchParams: Promise.resolve(params) }));

/** El puente de Capacitor de cada teléfono. `nativas` junta todo lo que la web le pide al shell. */
const nativas: string[] = [];
function telefono(plataforma: "ios" | "android", plugins: string[], sinConsulta = false) {
  const Plugins = Object.fromEntries(
    plugins.map((nombre) => [
      nombre,
      new Proxy(
        {},
        {
          get: (_t, metodo) => async () => {
            nativas.push(`${nombre}.${String(metodo)}`);
          },
        },
      ),
    ]),
  );
  return {
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => plataforma,
      ...(sinConsulta ? {} : { isPluginAvailable: (n: string) => plugins.includes(n) }),
      Plugins,
    },
  };
}

const DE_SIEMPRE = ["App", "Browser", "SocialLogin", "SplashScreen", "Purchases", "WidgetBridge"];
const IGUAL_QUE_ANTES: [string, object][] = [
  ["la web, en un navegador", {}],
  [
    "la web, con el Capacitor de npm pero sin shell",
    {
      Capacitor: {
        isNativePlatform: () => false,
        getPlatform: () => "web",
        isPluginAvailable: () => false,
        Plugins: {},
      },
    },
  ],
  ["el iPhone", telefono("ios", [...DE_SIEMPRE, "AccesibilidadCartera", "Haptics"])],
  ["la app de Android que ya está en los teléfonos", telefono("android", DE_SIEMPRE)],
  [
    "el binario 3 de Android, sin los avisos",
    telefono("android", [...DE_SIEMPRE, "PushNotifications", "Haptics"]),
  ],
  ["un puente que no sabe decir qué plugins trae", telefono("android", DE_SIEMPRE, true)],
];

beforeEach(() => {
  nativas.length = 0;
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("cerrar sesión", () => {
  it("cierra la sesión y lleva a la entrada del móvil, con el parámetro intacto", async () => {
    await expect(signOutAction(SALIDA)).rejects.toThrow(`REDIRECT ${SALIDA}`);
    expect(m.signOut).toHaveBeenCalledOnce();
  });

  it("la web de escritorio sigue yendo a la landing", async () => {
    await expect(signOutAction()).rejects.toThrow(/^REDIRECT \/$/);
    await expect(signOutAction(new FormData())).rejects.toThrow(/^REDIRECT \/$/);
  });
});

describe.each([
  ["1", "v2"],
  ["", "anterior"],
])("la entrada al llegar de cerrar sesión (shell v2: «%s»)", (bandera, cual) => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", bandera));

  it.each(IGUAL_QUE_ANTES)("%s: la misma pantalla y nada nativo", async (_donde, ventana) => {
    vi.stubGlobal("window", ventana);
    const antes = await pintar({});
    expect(antes).toContain(`data-entrada="${cual}"`);
    expect(await pintar({ salida: "1" })).toBe(antes);
    expect(await pintar({ salida: "1", next: "/m/gastos" })).toBe(
      await pintar({ next: "/m/gastos" }),
    );
    expect(nativas).toEqual([]);
  });

  it("solo la app de Android con los avisos los borra, y pinta lo mismo", async () => {
    vi.stubGlobal("window", telefono("android", [...DE_SIEMPRE, "AvisosDePago"]));
    const antes = await pintar({});
    expect(nativas).toEqual([]);
    expect(await pintar({ salida: "1" })).toBe(antes);
    expect(nativas).toEqual(["AvisosDePago.apagar"]);
  });
});
