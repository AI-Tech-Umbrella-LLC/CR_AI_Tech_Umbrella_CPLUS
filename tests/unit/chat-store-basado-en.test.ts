/**
 * El hilo guarda y lee «Basado en» (`chat_messages.basado_en`) de forma tolerante: si la base
 * todavía no tiene la columna, el turno se guarda igual y el hilo se lee igual, sin etiquetas.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Llamada = { op: "insert" | "select"; payload: unknown };
let llamadas: Llamada[] = [];
let sinColumna = false;
let filas: Record<string, unknown>[] = [];

function db() {
  return {
    from: () => ({
      insert: (rows: Record<string, unknown>[]) => {
        llamadas.push({ op: "insert", payload: rows });
        const falla = sinColumna && rows.some((r) => "basado_en" in r);
        return {
          select: async () =>
            falla
              ? { data: null, error: { message: 'column "basado_en" does not exist' } }
              : { data: rows.map((_, i) => ({ id: `id-${i}` })), error: null },
        };
      },
      select: (cols: string) => {
        llamadas.push({ op: "select", payload: cols });
        const falla = sinColumna && cols.includes("basado_en");
        const q = {
          gte: () => q,
          eq: () => q,
          order: () => q,
          limit: async () =>
            falla
              ? { data: null, error: { message: 'column "basado_en" does not exist' } }
              : { data: [...filas].reverse(), error: null },
        };
        return q;
      },
    }),
  };
}

vi.mock("@/lib/auth/auth-context", () => ({
  resolveAuth: async () => ({ db: db(), userId: "u1" }),
}));

const { appendChatMessages, loadRetainedChat } = await import("@/lib/ai/chat-store");

beforeEach(() => {
  llamadas = [];
  sinColumna = false;
  filas = [];
});

describe("appendChatMessages · basado_en", () => {
  it("guarda las etiquetas de la respuesta del asesor; el mensaje del usuario va vacío", async () => {
    const ids = await appendChatMessages(undefined, [
      { role: "user", content: "¿Me alcanza?" },
      { role: "assistant", content: "Sí.", basadoEn: ["Hoy", "Sobres"] },
    ]);
    expect(ids).toEqual(["id-0", "id-1"]);
    const rows = llamadas[0]!.payload as Record<string, unknown>[];
    expect(rows[0]!.basado_en).toBeNull();
    expect(rows[1]!.basado_en).toEqual(["Hoy", "Sobres"]);
  });

  it("sin etiquetas no toca la columna", async () => {
    await appendChatMessages(undefined, [{ role: "assistant", content: "Listo." }]);
    expect(llamadas).toHaveLength(1);
    expect("basado_en" in (llamadas[0]!.payload as Record<string, unknown>[])[0]!).toBe(false);
  });

  it("si la base no tiene la columna, guarda el turno sin etiquetas antes que perderlo", async () => {
    sinColumna = true;
    const ids = await appendChatMessages(undefined, [
      { role: "assistant", content: "Sí.", basadoEn: ["Hoy"] },
    ]);
    expect(ids).toEqual(["id-0"]);
    expect(llamadas.filter((l) => l.op === "insert")).toHaveLength(2);
  });
});

describe("loadRetainedChat · basado_en", () => {
  it("devuelve las etiquetas guardadas, solo en las respuestas del asesor y solo las conocidas", async () => {
    filas = [
      {
        id: "a",
        role: "user",
        content: "?",
        created_at: "2026-12-04T10:00:00Z",
        reply_to_message_id: null,
        basado_en: ["Hoy"],
      },
      {
        id: "b",
        role: "assistant",
        content: "!",
        created_at: "2026-12-04T10:00:01Z",
        reply_to_message_id: null,
        basado_en: ["Sobres", "Hoy", "x"],
      },
      {
        id: "c",
        role: "assistant",
        content: "viejo",
        created_at: "2026-12-04T10:00:02Z",
        reply_to_message_id: null,
        basado_en: null,
      },
    ];
    const hilo = await loadRetainedChat();
    expect(hilo.map((m) => m.basadoEn)).toEqual([[], ["Hoy", "Sobres"], []]);
  });

  it("si la base no tiene la columna, el hilo se lee igual (sin etiquetas), no vacío", async () => {
    sinColumna = true;
    filas = [
      {
        id: "b",
        role: "assistant",
        content: "!",
        created_at: "2026-12-04T10:00:01Z",
        reply_to_message_id: null,
      },
    ];
    const hilo = await loadRetainedChat();
    expect(hilo).toHaveLength(1);
    expect(hilo[0]!.basadoEn).toEqual([]);
    expect(llamadas.filter((l) => l.op === "select")).toHaveLength(2);
  });
});
