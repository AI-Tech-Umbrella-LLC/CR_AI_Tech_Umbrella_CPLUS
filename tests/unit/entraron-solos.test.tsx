import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { baseEnMemoria, type BaseEnMemoria } from "../stubs/cola-en-memoria";

/** La interfaz del registro automático: «Entraron solos», el interruptor y «Recordar». */

const h = vi.hoisted(() => ({ base: null as unknown }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  requireUser: async () => ({ id: "u-1" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => h.base }));
vi.mock("@/modules/financial-base/api/v2-actions", () => ({ deshacerRegistroSoloAction: vi.fn() }));
vi.mock("@/modules/account/api/actions", () => ({ pollIngestNowAction: vi.fn() }));

import { EntraronSolosV2 } from "@/app/(mobile)/m/components/v2/entraron-solos-v2";
import { setCorreoRegistraSoloAction } from "@/modules/account/api/correo-solo-actions";
import { IngestAddressCard } from "@/modules/account/components/ingest-address-card";
import { getCorreoRegistraSolo } from "@/modules/account/services/correo-solo-service";
import {
  EntraronSolosCard,
  EntraronSolosPlegada,
} from "@/modules/financial-base/components/v2/entraron-solos-card";
import { ofreceRecordar } from "@/modules/financial-base/engine/recordar-comercio";

const leer = (p: string) => readFileSync(p, "utf8");
const FILAS = [
  {
    id: "a-1",
    merchant: "Café Prueba",
    amount: 123456789.55,
    currency: "CRC",
    occurredOn: "2026-12-10",
    sobre: "Restaurantes",
  },
  {
    id: "a-2",
    merchant: null,
    amount: 2500,
    currency: "CRC",
    occurredOn: "2026-12-09",
    sobre: null,
  },
];

describe.each([
  ["web", (filas: typeof FILAS) => <EntraronSolosCard filas={filas} />],
  [
    "/m anterior",
    (filas: typeof FILAS) => <EntraronSolosPlegada filas={filas} piel="m" avisar={() => {}} />,
  ],
  ["/m v2", (filas: typeof FILAS) => <EntraronSolosV2 filas={filas} />],
])("«Entraron solos» en %s", (_n, pintar) => {
  const html = (filas: typeof FILAS) => renderToStaticMarkup(pintar(filas));

  it("sin filas no dibuja nada", () => {
    expect(html([])).toBe("");
  });

  it("va plegada, con el conteo, y cada fila dice el monto exacto", () => {
    const out = html(FILAS);
    expect(out).toMatch(/<details(?![^>]*\bopen\b)/);
    expect(out).toContain("Entraron solos (2)");
    expect(out).toContain("₡123.456.789,55");
    expect(out).toContain("₡2.500<");
    expect(out).toContain("10 dic, en Restaurantes");
    expect(out).toContain("9 dic, sin sobre");
    expect(out).toContain('aria-label="Deshacer Café Prueba, ₡123.456.789,55"');
  });
});

describe("cableado", () => {
  const RAIZ = "src/app/(mobile)/m";
  it("en /m se carga aparte y con las clases del mockup", () => {
    const envoltura = leer(`${RAIZ}/components/entraron-solos.tsx`);
    expect(envoltura.match(/dynamic\(/g)).toHaveLength(2);
    expect(envoltura).not.toMatch(/^import \{ EntraronSolos/m);
    const v2 = leer(`${RAIZ}/components/v2/entraron-solos-v2.tsx`);
    expect(v2).not.toMatch(/className="(?!mkv?-)/);
    expect(v2).not.toMatch(/from "@\/modules\/[a-z-]+"/);
  });

  it("deshacer llama a su acción y dice dónde quedó", () => {
    const gancho = leer("src/modules/financial-base/components/v2/use-deshacer-solo.ts");
    expect(gancho).toContain("deshacerRegistroSoloAction(id)");
    expect(gancho).toContain("Listo, volvió a «Pagos por guardar»");
  });

  it("Apple Wallet y los correos usan la misma fila de interruptor", () => {
    for (const c of ["ingest-address-card", "wallet-shortcut-card"])
      expect(leer(`src/modules/account/components/${c}.tsx`)).toContain("<RegistrarSolo");
  });
});

describe("el interruptor de «Correos del banco»", () => {
  let base: BaseEnMemoria;
  const fila = () => base.tablas.user_settings![0]!;
  beforeEach(() => {
    base = baseEnMemoria({
      user_settings: [
        { user_id: "u-1", email_auto_confirm: false, wallet_auto_confirm: false },
        { user_id: "u-2", email_auto_confirm: false },
      ],
    });
    h.base = base;
  });

  const tarjeta = (registraSolo: boolean | null) =>
    renderToStaticMarkup(<IngestAddressCard address="x@in.test" registraSolo={registraSolo} />);
  const NOMBRE = "Registrar solo cuando ya conozco el comercio";

  it("se ofrece solo si se pudo leer, y muestra cómo está", () => {
    expect(tarjeta(null)).not.toContain(NOMBRE);
    expect(tarjeta(false)).toContain(NOMBRE);
    expect(tarjeta(false)).not.toContain("checked");
    expect(tarjeta(true)).toContain("checked");
  });

  it("guarda la preferencia de la persona, sin tocar la de Apple Wallet ni la de otra", async () => {
    expect(await setCorreoRegistraSoloAction(true)).toEqual({ ok: true });
    expect(fila()).toMatchObject({ email_auto_confirm: true, wallet_auto_confirm: false });
    expect(base.tablas.user_settings![1]!.email_auto_confirm).toBe(false);
    expect(await getCorreoRegistraSolo()).toBe(true);
  });

  it("si no se pudo guardar, lo dice", async () => {
    base.fallar = () => ({ code: "42703", message: "sin columna" });
    expect(await setCorreoRegistraSoloAction(true)).toMatchObject({ ok: false });
    expect(await setCorreoRegistraSoloAction("sí")).toMatchObject({ ok: false });
    expect(fila().email_auto_confirm).toBe(false);
  });
});

it("«Recordar este comercio» sale en todo gasto con comercio y sobre", () => {
  const p = { kind: "gasto" as const, merchant: "Café Prueba" };
  expect(ofreceRecordar(p, "cat-1")).toBe(true);
  expect(ofreceRecordar(p, "")).toBe(false);
  expect(ofreceRecordar({ ...p, merchant: null }, "cat-1")).toBe(false);
  expect(ofreceRecordar({ ...p, kind: "ingreso" }, "cat-1")).toBe(false);
});
