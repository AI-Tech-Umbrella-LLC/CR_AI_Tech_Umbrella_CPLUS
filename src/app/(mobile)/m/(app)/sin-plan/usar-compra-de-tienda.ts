"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { capacitorPlatform, isCapacitor } from "@/lib/capacitor/native";
import {
  PRORATION_MODE,
  comprar,
  modoDeCambio,
  obtenerOfertas,
  type PaqueteOfertado,
} from "@/lib/capacitor/purchases";
import { configurarCompras, restaurar } from "@/lib/capacitor/purchases-sesion";
import type { PlanConPeriodos, Tarjeta } from "@/lib/billing/store-offerings";
import type { PaidPlan, Periodo } from "@/lib/plan";
import { registrarCambioDiferido } from "@/modules/account/api/cambio-diferido-actions";

/**
 * La compra en la tienda (App Store / Google Play, vía RevenueCat), sin pantalla: la usan el alta
 * (`ElegirPlanV2`) y el cambio de plan (`Paywall`). Fuera de la app la fase queda en "oculto".
 *
 * La compra NO cambia el plan: lo cambia el webhook de RevenueCat. Después de comprar se pregunta
 * a /api/account/plan cada 2 s durante 20 s y se entra a la app cuando llega.
 *
 * Con `actual` es un cambio: subir entra ya y se espera el plan nuevo; bajar o cambiar solo el
 * período entra al vencer lo pagado, así que no se espera nada: se anota el cambio en la cuenta
 * (`registrarCambioDiferido`, porque RevenueCat no avisa un DEFERRED de Play).
 */
export type FaseDeCompra =
  "oculto" | "cargando" | "sin-ofertas" | "lista" | "activando" | "pendiente" | "programado";

/** La suscripción de tienda que se está cambiando. */
export type PlanActualTienda = { productId: string; plan: PaidPlan; periodo: Periodo };

const INTERVALO_MS = 2_000;
const ESPERA_MAX_MS = 20_000;
/** Lo que se le da a la navegación para entrar a la app antes de cargar la página de nuevo. */
const ENTRADA_MAX_MS = 5_000;

const PLAN_DEMORADO =
  "Todavía no vemos tu plan activo. Si ya tenés una suscripción, esperá unos minutos y tocá «Restaurar compras». Si no, elegí un plan.";

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function planActual(): Promise<string | null> {
  try {
    const res = await fetch("/api/account/plan", { cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { plan?: unknown };
    return typeof body.plan === "string" ? body.plan : null;
  } catch {
    return null;
  }
}

export function useCompraDeTienda(userId: string, actual?: PlanActualTienda) {
  const router = useRouter();
  const [fase, setFase] = useState<FaseDeCompra>("oculto");
  const [ofertas, setOfertas] = useState<PlanConPeriodos<PaqueteOfertado>[]>([]);
  // Se decide en el cliente: el servidor no sabe desde qué dispositivo se abre la pantalla.
  const [plataforma, setPlataforma] = useState<string | null>(null);
  // Por id de paquete: el mismo plan tiene un paquete mensual y otro anual.
  const [comprando, setComprando] = useState<string | null>(null);
  const [restaurando, setRestaurando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const vivo = useRef(true);
  const planPagado = actual?.plan ?? null;
  const hayOfertas = ofertas.length > 0;

  useEffect(() => {
    vivo.current = true;
    if (!isCapacitor()) return;
    setPlataforma(capacitorPlatform());
    setFase("cargando");
    void (async () => {
      await configurarCompras(userId);
      const lista = await obtenerOfertas(planPagado).catch(() => []);
      if (!vivo.current) return;
      setOfertas(lista);
      setFase(lista.length > 0 ? "lista" : "sin-ofertas");
    })();
    return () => {
      vivo.current = false;
    };
  }, [userId, planPagado]);

  /**
   * Espera a que el webhook escriba el plan: cualquiera pago, o `objetivo` si es un cambio. Si no
   * llega, después de una compra se dice que quedó registrada y no se vuelven a ofrecer los planes
   * (podría pagar dos veces). Después de restaurar no hubo cobro: se vuelve a la lista.
   */
  const esperarPlan = useCallback(
    async (objetivo?: PaidPlan, alRestaurar = false) => {
      setFase("activando");
      setAviso(null);
      for (let t = 0; t < ESPERA_MAX_MS; t += INTERVALO_MS) {
        const plan = await planActual();
        if (!vivo.current) return;
        if (objetivo ? plan === objetivo : plan && plan !== "ninguno") {
          router.replace("/m");
          router.refresh();
          // Al entrar, esta pantalla se desmonta. Si sigue acá es porque Next guardó en el teléfono
          // que «/m» lleva a esta pantalla, de cuando no había plan, y ni le pregunta al servidor:
          // quien vencía y volvía a comprar quedaba en «Estamos activando…» sin poder entrar.
          // Cargar la página de nuevo sí le pregunta.
          await esperar(ENTRADA_MAX_MS);
          if (vivo.current) window.location.replace("/m");
          return;
        }
        await esperar(INTERVALO_MS);
        if (!vivo.current) return;
      }
      if (!alRestaurar) return setFase("pendiente");
      setFase(hayOfertas ? "lista" : "sin-ofertas");
      setAviso(PLAN_DEMORADO);
    },
    [router, hayOfertas],
  );

  const suscribirme = async (o: Tarjeta<PaqueteOfertado>, periodo: Periodo) => {
    setComprando(o.paquete.identifier);
    setAviso(null);
    const modoCambio = actual ? modoDeCambio(actual, { plan: o.plan, periodo }) : null;
    const r = await comprar(
      o.paquete,
      actual && modoCambio !== null
        ? { productoActual: actual.productId, prorationMode: modoCambio }
        : undefined,
    );
    if (!vivo.current) return;
    setComprando(null);
    if (!r.ok) {
      if ("error" in r) setAviso(r.error);
      return;
    }
    if (!actual) return void esperarPlan();
    // Diferido, o solo otro período del mismo plan: el plan efectivo no cambia hoy. Si anotarlo
    // falla, el aviso se muestra igual: el cambio ya lo tiene la tienda.
    if (modoCambio === PRORATION_MODE.DEFERRED || o.plan === actual.plan) {
      await registrarCambioDiferido(o.paquete.product.identifier).catch(() => null);
      if (!vivo.current) return;
      return setFase("programado");
    }
    void esperarPlan(o.plan);
  };

  const restaurarCompras = async () => {
    setRestaurando(true);
    setAviso(null);
    const r = await restaurar();
    if (!vivo.current) return;
    setRestaurando(false);
    if (!r.ok) return setAviso(r.error);
    if (r.activa) return void (actual ? router.refresh() : esperarPlan(undefined, true));
    setAviso("No encontramos compras para restaurar en esta cuenta de la tienda.");
  };

  return {
    fase,
    ofertas,
    plataforma,
    comprando,
    restaurando,
    ocupado: comprando !== null || restaurando,
    aviso,
    setAviso,
    esperarPlan,
    suscribirme,
    restaurarCompras,
  };
}
