/**
 * /api/rhythm/{job} — cada corrida deja sus contadores en el log. Vercel no guarda la respuesta de un
 * cron, así que sin esa línea no hay forma de saber qué hizo. Solo números: ni ids ni correos.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cron = vi.hoisted(() => ({
  runVentanaCron: vi.fn(),
  runCierreCron: vi.fn(),
  runRecordatorioDiarioCron: vi.fn(),
}));
vi.mock("@/lib/rhythm/cron-service", () => cron);

const recordar = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/push/recordar-gastos", () => ({ recordarGastosDeLaNoche: recordar }));

import { GET } from "@/app/api/rhythm/[job]/route";

const NUMEROS = { candidates: 40, sent: 3, porPush: 1, skipped: 37, frenados: 15 };
const llamar = (job: string, secreto = "s3cr3t") =>
  GET(
    new Request(`http://localhost/api/rhythm/${job}`, { headers: { "x-cron-secret": secreto } }),
    {
      params: Promise.resolve({ job }),
    },
  );

// El logger es el de verdad: lo que se mira es la línea que termina en los registros.
const consola = vi.spyOn(console, "log").mockImplementation(() => {});
const corridas = () =>
  consola.mock.calls
    .map(([linea]) => JSON.parse(String(linea)) as Record<string, unknown>)
    .filter((l) => l.message === "corrida del ritmo");

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CRON_SECRET = "s3cr3t";
  for (const correr of Object.values(cron)) correr.mockResolvedValue(NUMEROS);
});
afterEach(() => {
  delete process.env.CRON_SECRET;
});

describe("contadores de una corrida", () => {
  it.each(["ventana", "cierre", "diario"])("%s: una línea con los cinco números", async (job) => {
    const res = await llamar(job);
    expect(corridas()).toEqual([
      { ts: expect.any(String), level: "info", message: "corrida del ritmo", job, ...NUMEROS },
    ]);
    // La respuesta sigue siendo la de siempre.
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, job, ...NUMEROS });
  });

  it("si el resultado trajera algo de una persona, no llega al log", async () => {
    cron.runRecordatorioDiarioCron.mockResolvedValue({
      ...NUMEROS,
      userId: "persona-1",
      email: "persona@example.invalid",
    });
    await llamar("diario");
    expect(corridas()).toHaveLength(1);
    expect(JSON.stringify(consola.mock.calls)).not.toMatch(/persona/);
  });

  it("sin credencial, o si la corrida revienta, no hay línea de contadores", async () => {
    expect((await llamar("diario", "otro")).status).toBe(401);
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    cron.runRecordatorioDiarioCron.mockRejectedValue(new Error("base caída"));
    expect((await llamar("diario")).status).toBeGreaterThanOrEqual(500);
    err.mockRestore();
    expect(corridas()).toEqual([]);
  });
});

describe("el recordatorio de los gastos de la noche", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("lo dispara solo la corrida de cada hora, y solo con la bandera de push", async () => {
    await llamar("diario");
    vi.stubEnv("NEXT_PUBLIC_PUSH", "1");
    await llamar("ventana");
    await llamar("cierre");
    await llamar("diario", "otro");
    expect(recordar).not.toHaveBeenCalled();
    await llamar("diario");
    await vi.waitFor(() => expect(recordar).toHaveBeenCalledTimes(1));
  });

  it("si falla, la corrida del ritmo contesta igual; y si el ritmo falla, sale igual", async () => {
    vi.stubEnv("NEXT_PUBLIC_PUSH", "1");
    recordar.mockRejectedValueOnce(new Error("falló"));
    expect((await llamar("diario")).status).toBe(200);
    cron.runRecordatorioDiarioCron.mockRejectedValue(new Error("falló"));
    expect((await llamar("diario")).status).toBe(500);
    await vi.waitFor(() => expect(recordar).toHaveBeenCalledTimes(2));
  });
});
