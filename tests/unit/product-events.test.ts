import { describe, it, expect, vi, beforeEach } from "vitest";

// EVENTOS DE PRODUCTO: qué días se usa la app y qué se hace con cada aviso. Mismo molde que
// ai-events: NUNCA rompe al llamador, y lo que se escribe son SOLO los campos del tipo — ningún
// texto libre, ni montos, ni nada que la persona haya escrito.

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: vi.fn() }));

let configurado = true;
vi.mock("@/lib/auth/session", () => ({ isSupabaseConfigured: () => configurado }));

const insert = vi.fn(async (_row: unknown) => ({
  error: null as { message: string; code?: string } | null,
}));
const from = vi.fn((_t: string) => ({ insert }));
let clienteExplota = false;
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => {
    if (clienteExplota) throw new Error("service-role no configurado");
    return { from };
  },
}));

const warn = vi.fn();
const error = vi.fn();
vi.mock("@/lib/logger", () => ({
  logger: {
    warn: (...a: unknown[]) => warn(...a),
    error: (...a: unknown[]) => error(...a),
    info: vi.fn(),
  },
}));

import { recordProductEvent, type ProductEvent } from "@/lib/product-events";

beforeEach(() => {
  vi.clearAllMocks();
  configurado = true;
  clienteExplota = false;
  insert.mockResolvedValue({ error: null });
});

describe("recordProductEvent · qué se escribe", () => {
  it("dia_activo: la superficie y una vez por día", async () => {
    await recordProductEvent("u1", "2026-12-23", { kind: "dia_activo", superficie: "m" });
    expect(from).toHaveBeenCalledWith("product_events");
    expect(insert).toHaveBeenCalledWith({
      user_id: "u1",
      name: "dia_activo",
      local_day: "2026-12-23",
      props: { superficie: "m" },
      once_key: "dia",
    });
  });

  it("aviso_mostrado: el tipo de aviso, una vez por aviso y día", async () => {
    await recordProductEvent("u1", "2026-12-23", { kind: "aviso_mostrado", aviso: "cierre_mes" });
    expect(insert).toHaveBeenCalledWith({
      user_id: "u1",
      name: "aviso_mostrado",
      local_day: "2026-12-23",
      props: { aviso: "cierre_mes" },
      once_key: "cierre_mes",
    });
  });

  it("push_enviado: el tipo de aviso, una vez por aviso y día", async () => {
    await recordProductEvent("u1", "2026-12-23", { kind: "push_enviado", aviso: "cierre_mes" });
    expect(insert).toHaveBeenCalledWith({
      user_id: "u1",
      name: "push_enviado",
      local_day: "2026-12-23",
      props: { aviso: "cierre_mes" },
      once_key: "cierre_mes",
    });
  });

  it("push_abierto: el tipo de aviso, una vez por aviso y día", async () => {
    await recordProductEvent("u1", "2026-12-23", { kind: "push_abierto", aviso: "cierre_mes" });
    expect(insert).toHaveBeenCalledWith({
      user_id: "u1",
      name: "push_abierto",
      local_day: "2026-12-23",
      props: { aviso: "cierre_mes" },
      once_key: "cierre_mes",
    });
  });

  it("cierre_terminado: solo que lo terminó, una vez por día", async () => {
    await recordProductEvent("u1", "2026-12-02", { kind: "cierre_terminado" });
    expect(insert).toHaveBeenCalledWith({
      user_id: "u1",
      name: "cierre_terminado",
      local_day: "2026-12-02",
      props: {},
      once_key: "cierre",
    });
  });

  it("capsula_vista: una por día, sea cual sea la cápsula", async () => {
    await recordProductEvent("u1", "2026-12-02", { kind: "capsula_vista", capsula: "deuda_cara" });
    expect(insert).toHaveBeenCalledWith({
      user_id: "u1",
      name: "capsula_vista",
      local_day: "2026-12-02",
      props: { capsula: "deuda_cara" },
      once_key: "dia",
    });
  });

  it("capsula_respondida: cuál y qué hizo", async () => {
    await recordProductEvent("u1", "2026-12-02", {
      kind: "capsula_respondida",
      capsula: "deuda_cara",
      respuesta: "descartar",
    });
    expect(insert).toHaveBeenCalledWith({
      user_id: "u1",
      name: "capsula_respondida",
      local_day: "2026-12-02",
      props: { capsula: "deuda_cara", respuesta: "descartar" },
      once_key: "deuda_cara",
    });
  });

  it("aviso_respondido: el aviso y la respuesta", async () => {
    await recordProductEvent("u1", "2026-12-23", {
      kind: "aviso_respondido",
      aviso: "registro_diario",
      respuesta: "descartar",
    });
    expect(insert).toHaveBeenCalledWith({
      user_id: "u1",
      name: "aviso_respondido",
      local_day: "2026-12-23",
      props: { aviso: "registro_diario", respuesta: "descartar" },
      once_key: "registro_diario",
    });
  });

  it("lo escrito son EXACTAMENTE los campos del tipo: nada que venga de afuera se cuela", async () => {
    // Un llamador descuidado que arrastra campos de más (un monto, un comercio) no llega a la tabla.
    const sucio = {
      kind: "aviso_respondido",
      aviso: "registro_diario",
      respuesta: "cta",
      monto: 37747,
      comercio: "Súper",
      descripcion: "algo que escribió",
    } as unknown as ProductEvent;
    await recordProductEvent("u1", "2026-12-23", sucio);
    await recordProductEvent("u1", "2026-12-23", {
      kind: "dia_activo",
      superficie: "web",
      nota: "texto",
    } as unknown as ProductEvent);

    const permitidasProps: Record<string, string[]> = {
      dia_activo: ["superficie"],
      aviso_respondido: ["aviso", "respuesta"],
    };
    for (const [row] of insert.mock.calls) {
      const r = row as Record<string, unknown>;
      expect(Object.keys(r).sort()).toEqual(["local_day", "name", "once_key", "props", "user_id"]);
      expect(Object.keys(r.props as object).sort()).toEqual(permitidasProps[r.name as string]);
      expect(JSON.stringify(r)).not.toMatch(/37747|Súper|escribió|texto/);
    }
  });
});

describe("recordProductEvent · nunca rompe al llamador", () => {
  it("Supabase caído (el cliente lanza) → NO lanza, solo avisa", async () => {
    clienteExplota = true;
    await expect(
      recordProductEvent("u1", "2026-12-23", { kind: "dia_activo", superficie: "web" }),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });

  it("el insert devuelve error → NO lanza, solo avisa", async () => {
    insert.mockResolvedValue({ error: { message: "relation does not exist", code: "42P01" } });
    await expect(
      recordProductEvent("u1", "2026-12-23", { kind: "dia_activo", superficie: "web" }),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });

  it("23505 (ya registrado hoy) es el camino esperado: ni lanza ni loguea", async () => {
    insert.mockResolvedValue({ error: { message: "duplicate key value", code: "23505" } });
    await expect(
      recordProductEvent("u1", "2026-12-23", { kind: "dia_activo", superficie: "m" }),
    ).resolves.toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it("sin Supabase configurado no intenta escribir", async () => {
    configurado = false;
    await recordProductEvent("u1", "2026-12-23", { kind: "dia_activo", superficie: "m" });
    expect(insert).not.toHaveBeenCalled();
  });

  it("sin userId o sin día no escribe", async () => {
    await recordProductEvent("", "2026-12-23", { kind: "dia_activo", superficie: "m" });
    await recordProductEvent("u1", "", { kind: "dia_activo", superficie: "m" });
    expect(insert).not.toHaveBeenCalled();
  });
});
