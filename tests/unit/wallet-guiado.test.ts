import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  abrirAtajos,
  copiarCuandoLlegue,
  URL_PROBAR,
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
  });

  it("navega la página al esquema (el shell se lo pasa a iOS)", () => {
    const location = { href: "https://ejemplo.test/configuracion" };
    vi.stubGlobal("window", { location });
    abrirAtajos("shortcuts://");
    expect(location.href).toBe("shortcuts://");
  });
});
