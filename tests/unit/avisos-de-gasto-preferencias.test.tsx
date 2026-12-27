/**
 * Las preferencias del aviso de gastos: cómo se guardan (sin pisar a las demás) y cuándo se ven en
 * la web. Con la bandera de push apagada, la pantalla es la de siempre.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { baseEnMemoria, type FilaMem } from "../stubs/cola-en-memoria";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => vi.fn() }));
vi.mock("@/modules/account/api/actions", () => ({ updateNotificationPrefAction: vi.fn() }));

import { FILA_DE_GASTOS } from "@/lib/notifications/fila-de-gastos";
import {
  mergeNotificationPrefs,
  prefiereAvisoDeGastos,
  quiereAvisoDeGastos,
  setNotificationChannel,
} from "@/lib/notifications/preferences";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("lo guardado", () => {
  const ctxCon = (notifications: FilaMem | null) => {
    const base = baseEnMemoria({ user_settings: [{ user_id: "u-1", notifications }] });
    return { base, ctx: { db: base as never, userId: "u-1" } };
  };

  it("sin elegir nada, prendido", () => {
    for (const vacio of [null, undefined, {}, { email: false }]) {
      expect(prefiereAvisoDeGastos(vacio)).toBe(true);
    }
    expect(prefiereAvisoDeGastos({ gastoNuevo: false })).toBe(false);
  });

  it("cambiar un canal no pisa el aviso de gastos, y al revés", async () => {
    const { base, ctx } = ctxCon({ gastoNuevo: false });
    await setNotificationChannel("u-1", "email", false, ctx);
    expect(await quiereAvisoDeGastos("u-1", ctx)).toBe(false);
    await setNotificationChannel("u-1", "gastoNuevo", true, ctx);
    expect(await quiereAvisoDeGastos("u-1", ctx)).toBe(true);
    const quedo = base.tablas.user_settings![0]!.notifications as FilaMem;
    expect(mergeNotificationPrefs(quedo)).toEqual({ email: false, push: true, inApp: true });
    await setNotificationChannel("u-1", "push", false, ctx);
    expect(await quiereAvisoDeGastos("u-1", ctx)).toBe(false);
  });

  it("si no se puede leer o guardar, lanza en vez de pisar lo que había", async () => {
    const { base, ctx } = ctxCon({ gastoNuevo: false });
    const caida = { code: "57014", message: "caída" };
    base.fallarLectura = () => caida;
    await expect(setNotificationChannel("u-1", "email", false, ctx)).rejects.toThrow("57014");
    base.fallarLectura = () => null;
    base.fallar = () => caida;
    await expect(setNotificationChannel("u-1", "email", false, ctx)).rejects.toThrow("57014");
    expect(base.tablas.user_settings![0]!.notifications).toEqual({ gastoNuevo: false });
  });
});

describe("las filas de la web", () => {
  const canales = { email: true, push: true, inApp: true };
  const pintar = async (bandera: string, push = true) => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_PUSH", bandera);
    const { NotificationPrefs } = await import("@/modules/account/components/notification-prefs");
    return renderToStaticMarkup(<NotificationPrefs prefs={{ ...canales, push }} gastos />);
  };

  it("con la bandera apagada no cambia nada", async () => {
    const html = await pintar("");
    expect(html.match(/type="checkbox"/g)).toHaveLength(3);
    expect(html).toContain("Próximamente");
    expect(html).not.toContain("Gastos de tu banco");
  });

  it("con la bandera prendida se apaga aparte, y sin push no se ofrece", async () => {
    const html = await pintar("1");
    expect(html).not.toContain("Próximamente");
    expect(html).toContain("Gastos de tu banco");
    expect(html.match(/type="checkbox"/g)).toHaveLength(4);
    expect(await pintar("1", false)).not.toContain("Gastos de tu banco");
  });

  it("los textos no usan palabras nuestras", () => {
    const { label, hint, ayuda } = FILA_DE_GASTOS;
    const textos = `${label} ${hint} ${ayuda}`;
    expect(textos).not.toMatch(/propuesta|token|sincroniz|ingesta|push/i);
  });
});
