/** Cada persona ve solo el camino de su teléfono, y sin el enlace nuevo no cambia nada. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  shell: "web" as "web" | "ios" | "android",
  efectos: new Set<string>(),
}));

// Sin jsdom: «montar» es correr cada efecto una vez durante el render (como en ver-planes-navegador).
vi.mock("react", async (original) => {
  const real = await original<typeof import("react")>();
  const useEffect: typeof real.useEffect = (efecto) => {
    const clave = efecto.toString();
    if (estado.efectos.has(clave)) return;
    estado.efectos.add(clave);
    efecto();
  };
  return { ...real, useEffect };
});
vi.mock("@/lib/capacitor/native", async (original) => ({
  ...(await original<typeof import("@/lib/capacitor/native")>()),
  capacitorPlatform: () => estado.shell,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => () => {} }));
vi.mock("@/modules/account/api/wallet-actions", () => ({}));
vi.mock("qrcode", () => ({ default: { toDataURL: async () => "" } }));

import { WalletShortcutCard } from "@/modules/account/components/wallet-shortcut-card";

const IPHONE = (os: string, resto: string) =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS ${os} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${resto}`;
const SAFARI_27 = IPHONE("18_7", "Version/27.0 Mobile/15E148 Safari/604.1");
const SAFARI_26 = IPHONE("18_6", "Version/26.0 Mobile/15E148 Safari/604.1");
const APP_IOS = IPHONE("18_7", "Mobile/15E148");
const ANDROID =
  "Mozilla/5.0 (Linux; Android 15; Demo) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const COMPU =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

let guardado: string | null;
function pintar(
  userAgent: string,
  { shell = "web", nuevo = true }: { shell?: typeof estado.shell; nuevo?: boolean } = {},
) {
  estado.shell = shell;
  estado.efectos.clear();
  vi.stubGlobal("navigator", { userAgent, maxTouchPoints: userAgent === COMPU ? 0 : 5 });
  return renderToStaticMarkup(
    <WalletShortcutCard
      initial={{
        enabled: true,
        autoConfirm: false,
        tieneToken: true,
        ultimoUso: null,
        planIncluye: true,
      }}
      shortcutUrl="https://atajos.test/pago"
      shortcut27Url={nuevo ? "https://atajos.test/avisos" : null}
    />,
  );
}

beforeEach(() => {
  guardado = null;
  vi.stubGlobal("document", { addEventListener: () => {}, removeEventListener: () => {} });
  vi.stubGlobal("window", {
    location: { origin: "https://app.test" },
    localStorage: { getItem: () => guardado, setItem: (_k: string, v: string) => (guardado = v) },
  });
});
afterEach(() => vi.unstubAllGlobals());

const PREGUNTA = "¿Qué versión de iOS tiene tu iPhone?";
const NUEVO = "Importar los pagos de mi iPhone";
const DE_SIEMPRE = "Importar mis pagos de Apple Wallet";

describe("con el atajo de notificaciones", () => {
  it("iOS 27 en Safari: el nuevo, sin preguntar, y dice que apague el anterior", () => {
    const html = pintar(SAFARI_27);
    expect(html).toContain(NUEVO);
    expect(html).toContain("Si usabas «Cartera + Pago», apagalo.");
    expect(html).not.toContain(PREGUNTA);
    expect(html).not.toContain(DE_SIEMPRE);
  });

  it("iOS 26 en Safari: el de siempre, sin preguntar", () => {
    const html = pintar(SAFARI_26);
    expect(html).toContain(DE_SIEMPRE);
    expect(html).not.toContain(PREGUNTA);
    expect(html).not.toContain(NUEVO);
  });

  it("en la app se pregunta, y hasta contestar no salen los pasos", () => {
    const html = pintar(APP_IOS, { shell: "ios" });
    expect(html).toContain(PREGUNTA);
    expect(html).not.toContain("Agregar atajo</button>");
    expect(html).not.toContain("Probar conexión");
  });

  it.each([
    ["si", NUEVO],
    ["no", DE_SIEMPRE],
  ])("contestó «%s»: su camino, y puede cambiar la respuesta", (respuesta, titulo) => {
    guardado = respuesta;
    const html = pintar(APP_IOS, { shell: "ios" });
    expect(html).toContain(titulo);
    expect(html).toContain("Agregar atajo</button>");
    expect(html).toContain(PREGUNTA);
  });

  it.each(["web", "android"] as const)("Android (%s): solo los correos del banco", (shell) => {
    const html = pintar(ANDROID, { shell });
    expect(html).toContain('href="#correos-del-banco"');
    expect(html).not.toMatch(/Wallet|iPhone|atajo/i);
  });

  it("en una computadora sigue el código para abrirlo en el iPhone", () => {
    expect(pintar(COMPU)).toContain("Esto se configura desde tu iPhone");
  });

  it("nada de jerga en pantalla", () => {
    for (const html of [pintar(SAFARI_27), pintar(ANDROID), pintar(APP_IOS, { shell: "ios" })])
      expect(html).not.toMatch(/propuesta|token|sincroniz|ingesta/i);
  });
});

describe("sin la variable, como siempre", () => {
  it.each([
    [SAFARI_27, "web"],
    [APP_IOS, "ios"],
  ] as const)("iPhone", (ua, shell) => {
    const html = pintar(ua, { shell, nuevo: false });
    expect(html).toContain(DE_SIEMPRE);
    expect(html).toContain("Agregar atajo</button>");
    expect(html).not.toContain(PREGUNTA);
    expect(html).not.toContain("apagalo");
  });

  it("Android: nada en la app, el código en el navegador", () => {
    expect(pintar(ANDROID, { shell: "android", nuevo: false })).toBe("");
    expect(pintar(ANDROID, { nuevo: false })).toContain("Esto se configura desde tu iPhone");
  });
});
