/**
 * Lo propio del servidor (Node y edge), aparte de `sentry-options`, que también va al navegador.
 *
 * El cuerpo de una petición nunca sale de acá: puede traer un pago o el texto de una notificación del
 * banco, con un código adentro. El SDK lo captura aunque `sendDefaultPii` esté apagado, y también en
 * las trazas, que no pasan por `beforeSend`.
 */
import type { ErrorEvent, Event, EventHint } from "@sentry/nextjs";

import { beforeSend, COMMON_INIT } from "@/lib/observability/sentry-options";

export function sinCuerpo<T extends Event>(event: T): T {
  if (event.request && "data" in event.request) delete event.request.data;
  return event;
}

export const SERVER_INIT = {
  ...COMMON_INIT,
  beforeSend: (event: ErrorEvent, hint: EventHint) => beforeSend(sinCuerpo(event), hint),
  beforeSendTransaction: <T extends Event>(event: T): T => sinCuerpo(event),
};
