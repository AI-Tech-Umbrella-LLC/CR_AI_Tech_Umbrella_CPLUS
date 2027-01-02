/**
 * El layout de las pantallas con sesión de `/m`: qué monta, en qué orden y con qué datos. Es lo
 * que ve la app del teléfono, así que está escrito como el marcado completo de cada caso: si una
 * pieza se cae, cambia de lugar o recibe otro dato, falla.
 *
 * Cada pieza se reemplaza por un marcador con sus props. El muro de plan se prueba aparte, en
 * `mobile-layout-plan-wall.test.ts`.
 */
import { ElementType, parseDocument } from "htmlparser2";
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  plan: "progrupo" as string | null,
  motivo: null as string | null,
  monedaFalla: false,
}));

const marca = vi.hoisted(
  () => (nombre: string) =>
    function Marca({ children, ...props }: { children?: ReactNode }) {
      return (
        <i data-pieza={nombre} data-props={JSON.stringify(props)}>
          {children}
        </i>
      );
    },
);

vi.mock("next/navigation", () => ({
  usePathname: () => "/m",
  redirect: (destino: string) => {
    throw new Error(`redirect ${destino}`);
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-pathname": "/m" }) }));
vi.mock("@/lib/auth/session", () => ({ getUser: async () => estado.user }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    rpc: async () => ({ data: estado.plan, error: null }),
  }),
}));
vi.mock("@/lib/legal/aceptacion", () => ({ motivoAceptacion: async () => estado.motivo }));
vi.mock("@/modules/financial-base", () => ({
  getPrimaryCurrency: async () => {
    if (estado.monedaFalla) throw new Error("sin perfil");
    return "USD";
  },
  getDisplayCurrency: async () => "EUR",
}));
vi.mock("@/lib/time/user-time", () => ({
  getUserTimezone: async () => "America/Costa_Rica",
  knownUserTz: async () => "Europe/Madrid",
}));
vi.mock("@/components/legal/aceptar-terminos-banner", () => ({
  AceptarTerminosBanner: marca("terminos"),
}));
vi.mock("@/components/tz/timezone-sync", () => ({ TimezoneSync: marca("tz-sync") }));
vi.mock("@/components/tz/timezone-context", () => ({ TimezoneProvider: marca("tz") }));
vi.mock("@/components/layout/currency-context", () => ({ CurrencyProvider: marca("moneda") }));
vi.mock("@/app/(mobile)/m/components/crecimiento-context", () => ({
  CrecimientoBloqueadoProvider: marca("crecimiento"),
}));
vi.mock("@/app/(mobile)/m/components/app-lock-overlay", () => ({
  AppLockOverlay: marca("candado"),
}));
vi.mock("@/app/(mobile)/m/components/widget-snapshot-writer", () => ({
  WidgetSnapshotWriter: marca("widget"),
}));
vi.mock("@/app/(mobile)/m/components/mobile-rhythm-nudge", () => ({
  MobileRhythmNudge: marca("ritmo"),
}));
vi.mock("@/app/(mobile)/m/components/purchases-bootstrap", () => ({
  PurchasesBootstrap: marca("compras"),
}));
vi.mock("@/app/(mobile)/m/components/barra-inferior-movil", () => ({
  BarraInferiorMovil: marca("barra"),
}));
vi.mock("@/app/(mobile)/m/components/buscar-v2", () => ({ BuscarV2: marca("buscar") }));

import MobileAppLayout from "@/app/(mobile)/m/(app)/layout";

/** El marcado, una pieza por renglón: `nombre {props}`, con sangría según lo que envuelve. */
async function piezas(): Promise<string[]> {
  const stream = await renderToReadableStream(
    await MobileAppLayout({ children: <main data-pieza="pantalla" data-props="{}" /> }),
  );
  await stream.allReady;
  const lineas: string[] = [];
  const recorrer = (nodos: ReturnType<typeof parseDocument>["children"], nivel: number) => {
    for (const n of nodos) {
      if (n.type === ElementType.Comment) continue;
      // Nada fuera de las piezas conocidas: si aparece otro elemento o un texto suelto, falla.
      const esElemento =
        n.type === ElementType.Tag || n.type === ElementType.Script || n.type === ElementType.Style;
      if (!esElemento) throw new Error(`nodo inesperado: ${n.type}`);
      const pieza = n.attribs.class === "m-ambient" ? "fondo" : n.attribs["data-pieza"];
      if (!pieza) throw new Error(`elemento inesperado: <${n.name}>`);
      const props = n.attribs["data-props"] ?? "{}";
      lineas.push(`${"  ".repeat(nivel)}${pieza}${props === "{}" ? "" : ` ${props}`}`);
      recorrer(n.children, nivel + 1);
    }
  };
  recorrer(parseDocument(await new Response(stream).text()).children, 0);
  return lineas;
}

beforeEach(() => {
  Object.assign(estado, {
    user: { id: "u1" },
    plan: "progrupo",
    motivo: null,
    monedaFalla: false,
  });
  vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", "1");
  vi.stubEnv("MOBILE_DEMO_PREVIEW", "");
});
afterEach(() => vi.unstubAllEnvs());

const COMPLETO = [
  'tz {"value":"Europe/Madrid"}',
  '  moneda {"value":{"primary":"USD","display":"EUR"}}',
  '    crecimiento {"value":false}',
  "      fondo",
  "      candado",
  "      widget",
  '      compras {"userId":"u1"}',
  '      tz-sync {"savedTz":"America/Costa_Rica"}',
  "      ritmo",
  "      pantalla",
  "      barra",
  "      buscar",
];

describe("layout de (app) en /m", () => {
  it("con sesión y el shell v2: todas las piezas, en su orden", async () => {
    expect(await piezas()).toEqual(COMPLETO);
  });

  it("sin el shell v2 no hay barra; lo demás, igual", async () => {
    vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", "");
    expect(await piezas()).toEqual(COMPLETO.slice(0, -2));
  });

  it("términos pendientes: el aviso va después del ritmo y antes de la pantalla", async () => {
    estado.motivo = "primera";
    expect(await piezas()).toEqual([
      ...COMPLETO.slice(0, 9),
      '      terminos {"motivo":"primera"}',
      ...COMPLETO.slice(9),
    ]);
  });

  it("candados de Crecimiento: con Essential sí; con el plan sin leer, no", async () => {
    estado.plan = "ess";
    expect((await piezas())[2]).toBe('    crecimiento {"value":true}');
    estado.plan = null;
    expect((await piezas())[2]).toBe('    crecimiento {"value":false}');
  });

  it("si una moneda no se puede leer, cae a CRC y la pantalla se pinta igual", async () => {
    estado.monedaFalla = true;
    expect(await piezas()).toEqual([
      COMPLETO[0],
      '  moneda {"value":{"primary":"CRC","display":"EUR"}}',
      ...COMPLETO.slice(2),
    ]);
  });

  it("sin sesión va a /m/login; en modo demo se pinta sin datos de nadie", async () => {
    estado.user = null;
    await expect(piezas()).rejects.toThrow("redirect /m/login");
    vi.stubEnv("MOBILE_DEMO_PREVIEW", "1");
    expect(await piezas()).toEqual([
      'tz {"value":null}',
      '  moneda {"value":{"primary":"CRC","display":"CRC"}}',
      '    crecimiento {"value":false}',
      "      fondo",
      "      candado",
      "      widget",
      '      tz-sync {"savedTz":null}',
      "      ritmo",
      "      pantalla",
      "      barra",
      "      buscar",
    ]);
  });
});
