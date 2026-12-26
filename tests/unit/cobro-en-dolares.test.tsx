/**
 * «Cobramos en dólares (US$).» junto a los precios de /empezar y de las dos /suscripcion: solo en
 * la web. En la app cobran Apple y Google, y no aparece; tampoco va en el HTML del servidor.
 */
import type { ComponentType, ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  /** Dónde corre: `null` es el servidor (los efectos no corren). */
  cliente: null as "web" | "ios" | "android" | null,
  efectos: new Set<string>(),
}));

// Sin jsdom, como en `ver-planes-navegador.test.tsx`: «montar» es correr el efecto en el render.
// Solo el del hook; los del resto de la pantalla necesitan un documento.
vi.mock("react", async (original) => {
  const real = await original<typeof import("react")>();
  const useEffect: typeof real.useEffect = (efecto, deps) => {
    const clave = efecto.toString();
    if (estado.cliente === null || !clave.includes("isCapacitor"))
      return real.useEffect(efecto, deps);
    if (estado.efectos.has(clave)) return;
    estado.efectos.add(clave);
    efecto();
  };
  return { ...real, useEffect };
});
vi.mock("@/lib/capacitor/native", async (original) => ({
  ...(await original<typeof import("@/lib/capacitor/native")>()),
  isCapacitor: () => estado.cliente === "ios" || estado.cliente === "android",
}));
// Fuera de Next, `dynamic` no espera lo que carga: acá es un `lazy`, que el render sí espera.
vi.mock("next/dynamic", async () => {
  const { lazy } = await import("react");
  return {
    default: (cargar: () => Promise<ComponentType>) =>
      lazy(async () => ({ default: await cargar() })),
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/modules/account/api/subscription-actions", () => ({
  elegirPlanAction: vi.fn(),
  abrirFacturacionAction: vi.fn(),
}));

import { TarjetasDePlanV2 } from "@/app/(web-v2)/suscripcion-v2/acciones-v2";
import { PeriodoYPlanes } from "@/components/marketing/v3/empezar-planes";
import { PlanesPicker } from "@/modules/account/components/planes-picker";

const FRASE = "Cobramos en dólares (US$).";
const AYUDA = 'aria-label="Cómo se cobra"';

const PANTALLAS: [string, () => ReactNode][] = [
  ["/empezar", () => <PeriodoYPlanes plan="essplus" periodo="mensual" />],
  ["/suscripcion", () => <PlanesPicker actual="ninguno" />],
  ["/suscripcion v2", () => <TarjetasDePlanV2 actual="ninguno" />],
];

async function pintar(nodo: ReactNode, cliente: typeof estado.cliente): Promise<string> {
  estado.cliente = cliente;
  estado.efectos.clear();
  // Espera lo que se carga aparte (el «?» de la página anterior).
  const stream = await renderToReadableStream(nodo);
  await stream.allReady;
  return new Response(stream).text();
}

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_TIERS_V2", "1"));
afterEach(() => vi.unstubAllEnvs());

describe.each(PANTALLAS)("%s", (_nombre, nodo) => {
  it("en la web lo dice una vez, con su «?»", async () => {
    const h = await pintar(nodo(), "web");
    expect(h.split(FRASE)).toHaveLength(2);
    expect(h).toContain(AYUDA);
  });

  it.each([null, "ios", "android"] as const)(
    "no aparece en %s (null: el servidor)",
    async (cliente) => {
      const h = await pintar(nodo(), cliente);
      expect(h).not.toContain("Cobramos en dólares");
      expect(h).not.toContain(AYUDA);
    },
  );
});
