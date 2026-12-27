import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  abrirAtajos,
  copiarCuandoLlegue,
  esDispositivoIOS,
  tieneIOS27,
  URL_PROBAR,
  URL_PROBAR_AVISOS,
} from "@/modules/account/components/wallet-guiado";

/**
 * Flujo guiado de «Pagos con Apple Wallet»: la llave se copia SOLA (sin «Bearer») aunque llegue
 * después del toque, y «Probar conexión» corre el atajo por su nombre exacto.
 */

const LLAVE = "cpw_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_abcd";

class ClipboardItemFalso {
  constructor(public readonly items: Record<string, Promise<Blob> | Blob | string>) {}
}

let escrito: string | null;
let write: ReturnType<typeof vi.fn>;
let writeText: ReturnType<typeof vi.fn>;

function instalar({ conClipboardItem = true, writeFalla = false } = {}) {
  escrito = null;
  write = vi.fn(async (items: ClipboardItemFalso[]) => {
    if (writeFalla) throw new Error("NotAllowedError");
    const blob = await items[0]!.items["text/plain"];
    escrito = await (blob as Blob).text();
  });
  writeText = vi.fn(async (t: string) => {
    escrito = t;
  });
  vi.stubGlobal("navigator", { clipboard: { write, writeText } });
  if (conClipboardItem) vi.stubGlobal("ClipboardItem", ClipboardItemFalso);
  else vi.stubGlobal("ClipboardItem", undefined);
}

beforeEach(() => instalar());
afterEach(() => vi.unstubAllGlobals());

describe("copiarCuandoLlegue", () => {
  it("escribe en el toque y copia la llave sola cuando la acción vuelve", async () => {
    let entregar: (t: string | null) => void = () => {};
    const llave = new Promise<string | null>((r) => (entregar = r));

    const copia = copiarCuandoLlegue(llave);
    // El portapapeles se pidió ANTES de que llegara la llave (Safari exige el toque).
    expect(write).toHaveBeenCalledTimes(1);

    entregar(LLAVE);
    expect(await copia).toBe(true);
    expect(escrito).toBe(LLAVE);
    expect(escrito).not.toMatch(/bearer/i);
  });

  it("sin ClipboardItem, usa writeText con la llave", async () => {
    instalar({ conClipboardItem: false });
    expect(await copiarCuandoLlegue(Promise.resolve(LLAVE))).toBe(true);
    expect(writeText).toHaveBeenCalledWith(LLAVE);
    expect(escrito).toBe(LLAVE);
  });

  it("si write falla, prueba writeText", async () => {
    instalar({ writeFalla: true });
    expect(await copiarCuandoLlegue(Promise.resolve(LLAVE))).toBe(true);
    expect(escrito).toBe(LLAVE);
  });

  it("si la acción falló (sin llave), no copia nada y dice que no", async () => {
    expect(await copiarCuandoLlegue(Promise.resolve(null))).toBe(false);
    expect(escrito).toBeNull();
    expect(writeText).not.toHaveBeenCalled();
  });

  it("sin permiso de portapapeles, dice que no sin romper", async () => {
    instalar({ conClipboardItem: false });
    writeText.mockRejectedValueOnce(new Error("NotAllowedError"));
    expect(await copiarCuandoLlegue(Promise.resolve(LLAVE))).toBe(false);
  });
});

describe("abrir Atajos", () => {
  it("«Probar conexión» corre «Cartera + Pago» por su nombre", () => {
    const url = new URL(URL_PROBAR);
    expect(url.protocol).toBe("shortcuts:");
    expect(url.searchParams.get("name")).toBe("Cartera + Pago");
    expect(new URL(URL_PROBAR_AVISOS).searchParams.get("name")).toBe("Cartera + Avisos");
  });

  it("navega la página al esquema (el shell se lo pasa a iOS)", () => {
    const location = { href: "https://ejemplo.test/configuracion" };
    vi.stubGlobal("window", { location });
    abrirAtajos("shortcuts://");
    expect(location.href).toBe("shortcuts://");
  });
});

describe("esDispositivoIOS", () => {
  const UA = {
    iphone:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1",
    ipadViejo:
      "Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1 Mobile/15E148 Safari/604.1",
    // iPadOS 13+ y una Mac dan el MISMO user agent: lo que cambia es la pantalla táctil.
    macOIpad:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15",
    windows:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
    android:
      "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
  };

  it("iPhone y iPad en el navegador", () => {
    expect(esDispositivoIOS({ userAgent: UA.iphone, maxTouchPoints: 5 })).toBe(true);
    expect(esDispositivoIOS({ userAgent: UA.ipadViejo, maxTouchPoints: 5 })).toBe(true);
  });

  it("iPad que se presenta como Macintosh, por la pantalla táctil", () => {
    expect(esDispositivoIOS({ userAgent: UA.macOIpad, maxTouchPoints: 5 })).toBe(true);
  });

  it("una Mac de verdad no es iOS", () => {
    expect(esDispositivoIOS({ userAgent: UA.macOIpad, maxTouchPoints: 0 })).toBe(false);
    expect(esDispositivoIOS({ userAgent: UA.macOIpad })).toBe(false);
  });

  it("Windows y Android en el navegador no son iOS", () => {
    expect(esDispositivoIOS({ userAgent: UA.windows, maxTouchPoints: 10 })).toBe(false);
    expect(esDispositivoIOS({ userAgent: UA.android, maxTouchPoints: 5 })).toBe(false);
  });

  it("el shell de Capacitor manda sobre el user agent", () => {
    expect(esDispositivoIOS({ userAgent: UA.windows }, "ios")).toBe(true);
    expect(esDispositivoIOS({ userAgent: UA.iphone, maxTouchPoints: 5 }, "android")).toBe(false);
    expect(esDispositivoIOS({ userAgent: UA.iphone, maxTouchPoints: 5 }, "web")).toBe(true);
  });
});

describe("tieneIOS27", () => {
  const ua = (os: string, resto: string) =>
    `Mozilla/5.0 (iPhone; CPU iPhone OS ${os} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${resto}`;
  const safari = (v: string) => `Version/${v} Mobile/15E148 Safari/604.1`;

  it.each([
    ["Safari en iOS 27", ua("18_7", safari("27.0")), true],
    ["Safari en iOS 26, con el sistema congelado", ua("18_6", safari("26.1")), false],
    ["Safari en iOS 17", ua("17_4", safari("17.4")), false],
    [
      "iPad que se presenta como Macintosh",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15",
      true,
    ],
    ["Chrome dice la del sistema", ua("27_0", "CriOS/156.0 Mobile/15E148 Safari/604.1"), true],
    ["Chrome en iOS 26", ua("26_1", "CriOS/156.0 Mobile/15E148 Safari/604.1"), false],
    ["Firefox no la dice", ua("18_7", "FxiOS/150.0 Mobile/15E148 Safari/605.1.15"), null],
  ])("%s", (_n, userAgent, espera) => {
    expect(tieneIOS27(userAgent)).toBe(espera);
  });

  it("en la app no se sabe del 18 en adelante; antes sí", () => {
    expect(tieneIOS27(ua("18_7", "Mobile/15E148"), "ios")).toBeNull();
    expect(tieneIOS27(ua("17_6", "Mobile/15E148"), "ios")).toBe(false);
  });
});
