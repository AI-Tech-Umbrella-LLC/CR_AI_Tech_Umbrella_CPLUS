import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { baseEnMemoria, type FilaMem } from "../stubs/cola-en-memoria";

/** «Último aviso de cada banco», en «Correos del banco». */

const h = vi.hoisted(() => ({ base: null as unknown, tz: null as string | null }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => h.base }));
vi.mock("@/lib/time/user-time", () => ({ getUserTimezone: async () => h.tz }));

import { UltimosAvisos } from "@/modules/account/components/ultimos-avisos";
import { cuandoLlego, listUltimosAvisos } from "@/modules/account/services/ultimos-avisos-service";

const CR = "America/Costa_Rica";
// 8:00 p. m. del 26 en Costa Rica; en UTC ya es 27.
const AHORA = new Date("2026-12-27T02:00:00Z");
/** Intl separa «p. m.» con espacios que no se cortan. */
const plano = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");

const aviso = (bank_code: string | null, created_at: string, over: FilaMem = {}): FilaMem => ({
  source_kind: "bank_notification",
  bank_code,
  created_at,
  ...over,
});

describe("cuándo llegó, en la hora de la persona", () => {
  it.each([
    ["2026-12-26T21:37:00Z", "Hoy, 3:37 p. m."],
    ["2026-12-27T01:59:00Z", "Hoy, 7:59 p. m."],
    ["2026-12-26T05:30:00Z", "Ayer, 11:30 p. m."],
    ["2026-12-10T05:30:00Z", "9 dic"],
  ])("%s → %s", (iso, texto) => {
    expect(plano(cuandoLlego(iso, CR, AHORA))).toBe(texto);
  });

  it("en otra zona el mismo instante es otro día", () => {
    expect(plano(cuandoLlego("2026-12-26T21:37:00Z", "Europe/Madrid", AHORA))).toBe(
      "Ayer, 10:37 p. m.",
    );
  });
});

describe("por banco", () => {
  const montar = (cola: FilaMem[], transactions: FilaMem[] = []) => {
    h.base = baseEnMemoria({ ingest_proposals: cola, transactions });
  };
  const lista = async () =>
    (await listUltimosAvisos(AHORA)).map((a) => [a.banco, plano(a.cuando)]);

  it("el más nuevo de cada uno, sin contar Apple Pay ni lo que no trae banco", async () => {
    montar([
      aviso("BAC", "2026-12-20T18:00:00Z"),
      aviso("BAC", "2026-12-26T21:37:00Z", { status: "merged" }),
      aviso("BCR", "2026-12-10T18:00:00Z", { status: "discarded" }),
      aviso("BNCR", "2026-12-26T21:00:00Z", { source_kind: "apple_wallet" }),
      aviso(null, "2026-12-26T21:00:00Z"),
    ]);
    expect(await lista()).toEqual([
      ["BAC Credomatic", "Hoy, 3:37 p. m."],
      ["Banco de Costa Rica", "10 dic"],
    ]);
  });

  it("si los avisos ya se borraron, lo dicen los gastos que alguno confirmó", async () => {
    montar(
      [aviso("BAC", "2026-12-20T18:00:00Z")],
      [
        { bank_code: "BAC", created_at: "2026-10-01T00:00:00Z" },
        { bank_code: "BCR", created_at: "2026-10-01T00:00:00Z" },
      ],
    );
    expect(await lista()).toEqual([
      ["BAC Credomatic", "20 dic"],
      ["Banco de Costa Rica", "Hace más de 30 días"],
    ]);
  });

  it("sin nada, lista vacía y no se dibuja", async () => {
    montar([]);
    expect(await lista()).toEqual([]);
    expect(renderToStaticMarkup(<UltimosAvisos avisos={[]} />)).toBe("");
  });
});

describe("cableado", () => {
  it.each([
    "src/app/(dashboard)/configuracion/page.tsx",
    "src/app/(mobile)/m/(app)/perfil/configuracion-manager.tsx",
  ])("%s la muestra y tiene el ancla a la que lleva el aviso", (p) => {
    const src = readFileSync(p, "utf8");
    expect(src).toContain("<UltimosAvisos avisos={ultimosAvisos} />");
    expect(src).toContain('id="correos-del-banco"');
  });
});
