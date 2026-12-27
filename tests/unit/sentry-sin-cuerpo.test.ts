import { describe, expect, it } from "vitest";
import type { Event } from "@sentry/nextjs";
import { COMMON_INIT, sinCuerpo } from "@/lib/observability/sentry-options";

/** El cuerpo de una petición puede traer un pago, o un código del banco dentro de una notificación. */
describe("Sentry no recibe el cuerpo de las peticiones", () => {
  const evento = (): Event => ({
    request: { url: "https://app.test/api/ingest/wallet", data: { texto: "Tu código es 482913" } },
  });

  it("ni en los errores ni en las trazas", () => {
    for (const limpio of [sinCuerpo(evento()), COMMON_INIT.beforeSendTransaction(evento())]) {
      expect(limpio.request).toEqual({ url: "https://app.test/api/ingest/wallet" });
    }
  });
});
