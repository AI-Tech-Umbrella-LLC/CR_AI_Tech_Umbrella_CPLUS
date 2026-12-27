import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { ErrorEvent, Event } from "@sentry/nextjs";

vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SENTRY_DSN = "https://clave@sentry.test/1";
});

import { SERVER_INIT } from "@/lib/observability/sentry-servidor";

/** El cuerpo de una petición puede traer un pago, o un código del banco dentro de una notificación. */
describe("Sentry no recibe el cuerpo de las peticiones", () => {
  const evento = (): Event => ({
    request: { url: "https://app.test/api/ingest/wallet", data: { texto: "Tu código es 482913" } },
  });

  it("ni en los errores ni en las trazas", () => {
    const error = SERVER_INIT.beforeSend(evento() as ErrorEvent, {});
    const traza = SERVER_INIT.beforeSendTransaction(evento());
    for (const limpio of [error, traza]) {
      expect(limpio?.request).toEqual({ url: "https://app.test/api/ingest/wallet" });
    }
  });

  it.each(["sentry.server.config.ts", "sentry.edge.config.ts"])("%s lo usa", (ruta) => {
    expect(readFileSync(ruta, "utf8")).toContain("Sentry.init({ ...SERVER_INIT })");
  });
});
