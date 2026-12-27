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

import { filasDeGasto } from "@/lib/notifications/filas-de-gasto";
import {
  getAjustesDeGasto,
  mergeAjustesDeGasto,
  mergeNotificationPrefs,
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

  it("sin elegir nada: el aviso prendido y el detalle apagado", () => {
    for (const vacio of [null, undefined, {}, { email: false }]) {
      expect(mergeAjustesDeGasto(vacio)).toEqual({ gastoNuevo: true, gastoConDetalle: false });
    }
  });

  it("cambiar un canal no pisa los ajustes de gastos, y al revés", async () => {
    const { base, ctx } = ctxCon({ gastoNuevo: false, gastoConDetalle: true });
    await setNotificationChannel("u-1", "email", false, ctx);
    await setNotificationChannel("u-1", "gastoNuevo", true, ctx);
    const quedo = base.tablas.user_settings![0]!.notifications as FilaMem;
    expect(mergeNotificationPrefs(quedo)).toEqual({ email: false, push: true, inApp: true });
    expect(await getAjustesDeGasto("u-1", ctx)).toEqual({
      gastoNuevo: true,
      gastoConDetalle: true,
      push: true,
    });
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
  const pintar = async (bandera: string, push = true, gastoNuevo = true) => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_PUSH", bandera);
    const { NotificationPrefs } = await import("@/modules/account/components/notification-prefs");
    return renderToStaticMarkup(
      <NotificationPrefs
        prefs={{ ...canales, push }}
        gastos={{ gastoNuevo, gastoConDetalle: false }}
      />,
    );
  };

  it("con la bandera apagada no cambia nada", async () => {
    const html = await pintar("");
    expect(html.match(/type="checkbox"/g)).toHaveLength(3);
    expect(html).toContain("Próximamente");
    expect(html).not.toContain("Gastos de tu banco");
  });

  it("con la bandera prendida se apagan aparte, y el detalle depende del aviso", async () => {
    const html = await pintar("1");
    expect(html).not.toContain("Próximamente");
    expect(html).toContain("Gastos de tu banco");
    expect(html).toContain("Mostrar monto y comercio");
    expect(await pintar("1", true, false)).not.toContain("Mostrar monto y comercio");
    expect(await pintar("1", false)).not.toContain("Gastos de tu banco");
  });

  it("los textos no usan palabras nuestras", () => {
    const textos = JSON.stringify(filasDeGasto({ gastoNuevo: true, gastoConDetalle: true }));
    expect(textos).not.toMatch(/propuesta|token|sincroniz|ingesta|push/i);
  });
});
