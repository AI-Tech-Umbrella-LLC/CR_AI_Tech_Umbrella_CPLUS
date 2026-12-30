/**
 * El servidor de correo corta la conexión mientras el sondeo se autentica. Contra el `imapflow`
 * real y un servidor IMAP mínimo en esta máquina: el corte tiene que terminar como un error de la
 * ruta, y el sondeo siguiente seguir normal.
 */
import { createServer, type AddressInfo, type Server } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const servidor = vi.hoisted(() => ({ puerto: 0, corta: true, comandos: [] as string[] }));
vi.mock("imapflow", async (original) => {
  const { ImapFlow } = await original<typeof import("imapflow")>();
  return {
    ImapFlow: class extends ImapFlow {
      constructor(o: ConstructorParameters<typeof ImapFlow>[0]) {
        super({ ...o, host: "127.0.0.1", port: servidor.puerto, secure: false });
      }
    },
  };
});
vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({
    GMAIL_IMAP_HOST: "imap.test",
    GMAIL_IMAP_USER: "buzon@example.test",
    GMAIL_IMAP_APP_PASSWORD: "clave-inventada",
  }),
}));
vi.mock("@/lib/supabase/service-role", () => ({ createServiceRoleClient: () => ({}) }));
const registro = vi.hoisted(() => ({
  error: vi.fn(),
  warn: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
}));
vi.mock("@/lib/logger", () => ({ logger: registro }));

import { GET } from "@/app/api/ingest/email/poll/route";

const sondear = () =>
  GET(new Request("http://localhost/api/ingest/email/poll", { headers: { "x-cron-secret": "s" } }));

let imap: Server;
const sueltos: unknown[] = [];
const anotar = (motivo: unknown) => void sueltos.push(motivo);

beforeAll(async () => {
  imap = createServer((socket) => {
    socket.on("error", () => {});
    socket.write("* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN SASL-IR] listo\r\n");
    socket.on("data", (datos) => {
      for (const linea of datos.toString().split("\r\n").filter(Boolean)) {
        const [tag, comando = ""] = linea.split(" ");
        servidor.comandos.push(comando);
        if (comando === "AUTHENTICATE" && servidor.corta) return void socket.end();
        if (comando === "LIST") socket.write('* LIST (\\HasNoChildren) "/" "INBOX"\r\n');
        if (comando === "SELECT") {
          socket.write("* FLAGS (\\Seen)\r\n* 0 EXISTS\r\n* OK [UIDVALIDITY 1] ok\r\n");
        }
        if (comando === "LOGOUT") socket.write("* BYE chau\r\n");
        socket.write(`${tag} OK listo\r\n`);
      }
    });
  });
  await new Promise<void>((listo) => imap.listen(0, "127.0.0.1", listo));
  servidor.puerto = (imap.address() as AddressInfo).port;
  process.on("unhandledRejection", anotar);
});
afterAll(async () => {
  process.off("unhandledRejection", anotar);
  await new Promise((listo) => imap.close(listo));
});
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", "s");
  servidor.comandos.length = 0;
  sueltos.length = 0;
});
afterEach(() => vi.unstubAllEnvs());

it("el corte sale como un error de la ruta, y el sondeo siguiente sigue normal", async () => {
  servidor.corta = true;
  const cortado = await sondear();
  await new Promise((r) => setTimeout(r, 50)); // lo suelto aparece después de contestar

  expect(servidor.comandos).toContain("AUTHENTICATE");
  expect(sueltos).toEqual([]);
  expect(cortado.status).toBe(500);
  expect(registro.error).toHaveBeenCalledWith(
    "email-ingest: fallo del poll IMAP",
    expect.objectContaining({ message: "Unexpected close" }),
  );
  const escrito = JSON.stringify([
    registro.error.mock.calls,
    registro.warn.mock.calls,
    await cortado.json(),
  ]);
  expect(escrito).not.toMatch(/buzon|clave-inventada|example\.test/);

  servidor.corta = false;
  const siguiente = await sondear();
  expect(siguiente.status).toBe(200);
  expect(await siguiente.json()).toMatchObject({ ok: true, procesados: 0 });
  expect(sueltos).toEqual([]);
});
