"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { tarjetasDelPeriodo } from "@/lib/billing/store-offerings";
import { resumenDelPlan } from "@/lib/billing/paywall-planes";
import { PLAN_BENEFITS, PLAN_LABEL, type Periodo } from "@/lib/plan";
import { formatDateLong } from "@/lib/format";
import { Icon } from "@/components/ui/icon";
import { MContentCard } from "../../components/content-kit";
import { Segmented } from "../../components/form-kit";
import { useCompraDeTienda, type PlanActualTienda } from "./usar-compra-de-tienda";

/**
 * Cambio de plan dentro de la app (/m/perfil/plan), para quien ya paga en la tienda. El alta es
 * `ElegirPlanV2`; la compra es la misma (`useCompraDeTienda`). Fuera de la app no pinta nada.
 *
 * Reglas de tienda (Apple 3.1.1 / 3.1.2, Google Payments), y por eso esta pantalla es así:
 *  · El precio es `product.priceString` tal cual lo da la tienda. Ningún precio nuestro.
 *  · Restaurar compras, enlaces a Términos y Privacidad, y el texto de renovación automática
 *    con cómo cancelar desde la tienda.
 *  · Nada de Stripe, la web ni «más barato en otro lado».
 *  · El ahorro del anual se calcula con los dos precios de la MISMA tienda (`product.price`),
 *    redondeado hacia abajo; si la tienda no trae alguno de los dos, no se dice nada.
 *  · Un cambio de plan no estrena prueba gratis: acá no se menciona.
 *
 * La tarjeta de su plan y período queda marcada y deshabilitada, y las demás reemplazan la
 * suscripción. Una suscripción de Play no se cambia desde un iPhone ni al revés: con otra
 * plataforma los botones quedan deshabilitados.
 */
const OPCIONES_PERIODO = [
  { value: "mensual", label: "Mensual" },
  { value: "anual", label: "Anual" },
];
const POR: Record<Periodo, string> = { mensual: "por mes", anual: "por año" };
const CADA: Record<Periodo, string> = { mensual: "cada mes", anual: "cada año" };

export function Paywall({
  userId,
  actual,
  plataformaTienda = null,
  finDePeriodo = null,
}: {
  userId: string;
  /** El plan y período que se pagan hoy. */
  actual: PlanActualTienda;
  /** La tienda donde se pagó (`store_platform`). */
  plataformaTienda?: "ios" | "android" | null;
  /** Fin del período pagado (`store_period_end`), para el aviso. */
  finDePeriodo?: string | null;
}) {
  const router = useRouter();
  const tienda = useCompraDeTienda(userId, actual);
  const { fase, ofertas, comprando, restaurando, ocupado, aviso } = tienda;
  const { esperarPlan, suscribirme, restaurarCompras } = tienda;
  const [periodo, setPeriodo] = useState<Periodo>(actual.periodo);
  const mismaPlataforma = tienda.plataforma === plataformaTienda;

  if (fase === "oculto") return null;

  const tarjetas = tarjetasDelPeriodo(ofertas, periodo);
  // El selector solo aparece si la tienda trae algún anual; si no, es el paywall de siempre.
  const hayAnual = ofertas.some((g) => g.anual !== null);

  if (fase === "activando") {
    return (
      <MContentCard style={{ marginTop: 14 }}>
        <p style={{ margin: 0, fontWeight: 600 }} role="status">
          Estamos activando tu plan…
        </p>
      </MContentCard>
    );
  }

  if (fase === "programado") {
    return (
      <MContentCard style={{ marginTop: 14 }}>
        <p style={{ margin: 0, fontWeight: 600 }} role="status">
          {finDePeriodo
            ? `Tu cambio se aplica el ${formatDateLong(finDePeriodo)}.`
            : "Tu cambio se aplica cuando termine tu período actual."}
        </p>
        <button
          type="button"
          className="m-btn m-btn-block m-btn-primary"
          style={{ marginTop: 12 }}
          onClick={() => {
            router.replace("/m/perfil");
            router.refresh();
          }}
        >
          Volver a Configuración
        </button>
      </MContentCard>
    );
  }

  if (fase === "pendiente") {
    return (
      <MContentCard style={{ marginTop: 14 }}>
        <p style={{ margin: 0, fontWeight: 600 }} role="status">
          Tu compra se registró; el plan se activa en unos minutos.
        </p>
        <button
          type="button"
          className="m-btn m-btn-block m-btn-primary"
          style={{ marginTop: 12 }}
          onClick={() => void esperarPlan()}
        >
          Actualizar
        </button>
      </MContentCard>
    );
  }

  return (
    <div style={{ marginTop: 14 }}>
      {fase === "cargando" ? (
        <>
          <div className="m-skel" style={{ height: 150, marginBottom: 12 }} aria-hidden />
          <div className="m-skel" style={{ height: 150, marginBottom: 12 }} aria-hidden />
          <div className="m-skel" style={{ height: 150, marginBottom: 12 }} aria-hidden />
        </>
      ) : fase === "sin-ofertas" ? (
        <MContentCard style={{ marginBottom: 12 }}>
          <p style={{ margin: 0 }}>No pudimos cargar los planes. Intentá más tarde.</p>
        </MContentCard>
      ) : (
        <>
          {hayAnual ? (
            <Segmented
              name="periodo"
              label="Período de pago"
              value={periodo}
              onChange={(v) => setPeriodo(v === "anual" ? "anual" : "mensual")}
              options={OPCIONES_PERIODO}
            />
          ) : null}
          {!mismaPlataforma ? (
            <p className="muted" role="note" style={{ fontSize: 13, margin: "0 0 12px" }}>
              Tu suscripción es de {plataformaTienda === "ios" ? "App Store" : "Google Play"}: el
              cambio se hace desde un dispositivo con esa tienda.
            </p>
          ) : null}
          {tarjetas.map((o) => {
            const esActual = o.plan === actual.plan && periodo === actual.periodo;
            const resumen = resumenDelPlan(o.plan);
            return (
              <MContentCard key={o.paquete.identifier} style={{ marginBottom: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 17 }}>{PLAN_LABEL[o.plan]}</div>
                <div style={{ marginTop: 4 }}>
                  <span style={{ fontWeight: 700, fontSize: 20 }}>
                    {o.paquete.product.priceString}
                  </span>{" "}
                  <span className="muted" style={{ fontSize: 13 }}>
                    {POR[periodo]}
                  </span>
                </div>
                {resumen.length > 0 ? (
                  <div className="muted" style={{ marginTop: 4, fontSize: 13 }}>
                    {resumen.join(" · ")}
                  </div>
                ) : null}
                {o.ahorro !== null ? (
                  <div
                    style={{ marginTop: 4, fontSize: 13, fontWeight: 600, color: "var(--success)" }}
                  >
                    Ahorrás {o.ahorro}% frente a pagar mes a mes
                  </div>
                ) : null}
                <ul className="m-beneficios">
                  {PLAN_BENEFITS[o.plan]
                    .filter((b) => !resumen.includes(b))
                    .slice(0, 3)
                    .map((b) => (
                      <li key={b}>
                        <Icon name="check" width={2.6} />
                        <span>{b}</span>
                      </li>
                    ))}
                </ul>
                <button
                  type="button"
                  className="m-btn m-btn-block m-btn-primary"
                  style={{ marginTop: 12 }}
                  disabled={ocupado || esActual || !mismaPlataforma}
                  onClick={() => void suscribirme(o, periodo)}
                >
                  {comprando === o.paquete.identifier
                    ? "Abriendo la tienda…"
                    : esActual
                      ? "Tu plan actual"
                      : "Cambiar"}
                </button>
              </MContentCard>
            );
          })}
        </>
      )}

      {aviso ? (
        <p role="alert" style={{ margin: "0 0 12px", fontSize: 13.5, color: "var(--danger)" }}>
          {aviso}
        </p>
      ) : null}

      <button
        type="button"
        className="m-btn m-btn-block m-btn-ghost"
        disabled={ocupado || fase === "cargando"}
        onClick={() => void restaurarCompras()}
      >
        {restaurando ? "Restaurando…" : "Restaurar compras"}
      </button>

      <p className="muted" style={{ fontSize: 12, lineHeight: 1.5, margin: "12px 0 6px" }}>
        La suscripción se renueva automáticamente {CADA[periodo]} hasta que la cancelés desde los
        ajustes de tu App Store o Google Play, al menos 24 horas antes del fin del período.
      </p>
      <p style={{ fontSize: 12, margin: 0 }}>
        <Link href="/terminos">Términos y condiciones</Link> ·{" "}
        <Link href="/privacidad">Política de privacidad</Link>
      </p>
    </div>
  );
}
