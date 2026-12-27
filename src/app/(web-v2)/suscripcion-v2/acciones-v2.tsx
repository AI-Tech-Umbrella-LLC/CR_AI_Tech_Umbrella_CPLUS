"use client";

/**
 * Lo que se toca en `/suscripcion` v2: elegir plan, deshacer un cambio, continuar al pago y abrir
 * la facturación. Mismas acciones y mismos textos que `PlanesPicker`, `SeguirEnPlanButton`,
 * `ContinuarPago` y `FacturacionButton`; lo que cambia es el marcado. Reglas de texto: nunca «ilimitado» y nunca «tokens».
 */
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { AyudaV2 } from "@/app/(mobile)/m/components/v2/ayuda-v2";
import { AYUDA_DEL_COBRO, CobroEnDolares } from "@/components/shared/cobro-en-dolares";
import { tiersV2Enabled } from "@/lib/flags";
import {
  AGENT_LEVEL,
  PLAN_BENEFITS,
  PLAN_LABEL,
  PLAN_PROMISE,
  PLAN_RANK,
  planesEnVenta,
  precioPara,
  TRIAL_DAYS,
  type PaidPlan,
  type Plan,
} from "@/lib/plan";
import {
  COBRO_DE_LISTA,
  notaDeMaxPlus,
  notaSinCrecimiento,
  planDestacado,
  precioDeTarjeta,
  type CobroEnPantalla,
} from "@/lib/planes/vitrina";
import {
  abrirFacturacionAction,
  cancelarBajadaAction,
  elegirPlanAction,
} from "@/modules/account/api/subscription-actions";

function Aviso({ error, children }: { error?: boolean; children: string | null }) {
  return children ? (
    <p className={`mk-sub ${error ? "mk-tn" : "mk-tp"}`} role={error ? "alert" : "status"}>
      {children}
    </p>
  ) : null;
}

export function TarjetasDePlanV2({
  actual,
  programado = false,
  cobro = COBRO_DE_LISTA,
}: {
  actual: Plan;
  programado?: boolean;
  /** El período y el precio con que se le cobra a esta cuenta. */
  cobro?: CobroEnPantalla;
}) {
  const router = useRouter();
  const v2 = tiersV2Enabled();
  const destacado = planDestacado(v2);
  const [pendiente, empezar] = useTransition();
  // El aviso de una bajada vale mientras siga programada: con «Seguir en…» deja de ser cierto.
  const [nota, setNota] = useState<{ texto: string; bajada: boolean } | null>(null);
  const aviso = nota && (programado || !nota.bajada) ? nota.texto : null;
  const [error, setError] = useState<string | null>(null);
  const [eligiendo, setEligiendo] = useState<PaidPlan | null>(null);

  const elegir = (plan: PaidPlan) => {
    setNota(null);
    setError(null);
    setEligiendo(plan);
    empezar(async () => {
      const r = await elegirPlanAction(plan);
      setEligiendo(null);
      if (!r.ok) {
        setError(r.message ?? "No pudimos completar el cambio.");
        return;
      }
      // Subida o alta: Stripe. Bajada: no hay URL, solo el aviso de cuándo entra.
      if (r.url) {
        window.location.href = r.url;
        return;
      }
      setNota({ texto: r.message ?? "Listo.", bajada: PLAN_RANK[plan] < PLAN_RANK[actual] });
      // Para que la tarjeta de estado muestre el cambio recién programado.
      router.refresh();
    });
  };

  return (
    <section className="sus2-planes" aria-label="Planes">
      <div className="sus2-grilla">
        {planesEnVenta(v2).map((plan) => {
          const esActual = plan === actual;
          const esDestacado = plan === destacado;
          const agente = AGENT_LEVEL[plan];
          const sinCrecimiento = notaSinCrecimiento(plan);
          const { precio, cada } = precioDeTarjeta(plan, actual, cobro);
          const deMaxPlus = notaDeMaxPlus(plan, actual, cobro);
          return (
            <div
              key={plan}
              className="mk-card sus2-plan"
              data-plan={plan}
              data-actual={esActual ? "" : undefined}
              data-destacado={esDestacado ? "" : undefined}
            >
              <div className="mk-r mk-sp">
                <h2 className="mk-h3">{PLAN_LABEL[plan]}</h2>
                {/* El plan que ya tiene pesa más que la recomendación. */}
                {esActual ? (
                  <span className="mk-chip mk-neu">Tu plan</span>
                ) : esDestacado ? (
                  <span className="mk-chip mk-pos">
                    {v2 ? "Recomendado" : "La experiencia completa"}
                  </span>
                ) : null}
              </div>
              <p className="mk-sub">{PLAN_PROMISE[plan]}</p>
              <p>
                <span className="sus2-precio">${precio}</span>
                <span className="mk-sub">{` ${cada}`}</span>
              </p>
              {deMaxPlus ? <p className="mk-sub">{deMaxPlus}</p> : null}

              <div className="sus2-agente">
                <span className="mk-ey">My Agent C+</span>
                <strong>{agente.nivel}</strong>
                <span className="mk-sub">{agente.detalle}</span>
                <div className="sus2-medidor" aria-hidden="true">
                  {[1, 2, 3].map((t) => (
                    <i key={t} data-on={t <= agente.tramos ? "" : undefined} />
                  ))}
                </div>
              </div>

              <ul className="sus2-beneficios">
                {PLAN_BENEFITS[plan].map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
              {sinCrecimiento ? <p className="mk-sub">{sinCrecimiento}</p> : null}

              <button
                type="button"
                className={`mk-btn mk-mt${esDestacado && !esActual ? "" : " mk-sec"}`}
                disabled={esActual || pendiente}
                onClick={() => elegir(plan)}
              >
                {esActual
                  ? "Tu plan actual"
                  : eligiendo === plan
                    ? "Abriendo…"
                    : PLAN_RANK[plan] < PLAN_RANK[actual]
                      ? `Bajar a ${PLAN_LABEL[plan]}`
                      : `Pasar a ${PLAN_LABEL[plan]}`}
              </button>
            </div>
          );
        })}
      </div>
      <CobroEnDolares
        className="mk-sub"
        ayuda={<AyudaV2 titulo={AYUDA_DEL_COBRO.titulo}>{AYUDA_DEL_COBRO.texto}</AyudaV2>}
      />
      <Aviso>{aviso}</Aviso>
      <Aviso error>{error}</Aviso>
      {cobro.periodo === "anual" ? (
        <p className="mk-sub">
          Al subir de plan, el cambio entra de una y se cobra la diferencia. Al bajar, seguís con tu
          plan actual hasta que venza el año que ya pagaste, y ahí entra el nuevo.
        </p>
      ) : (
        <p className="mk-sub">
          Al subir de plan, el cambio entra de una y se cobra la diferencia. Al bajar, seguís con tu
          plan actual hasta que venza el mes que ya pagaste — y ahí entra el nuevo.
        </p>
      )}
    </section>
  );
}

/** «Continuar al pago»: quien ya eligió plan afuera llega con él puesto y un solo botón. */
export function ContinuarPagoV2({
  plan,
  conCodigo = false,
  yaUsoPrueba = false,
}: {
  plan: PaidPlan;
  /** Va con el precio con código de referido. */
  conCodigo?: boolean;
  /** Ya tuvo la prueba gratis: el checkout le cobra hoy. */
  yaUsoPrueba?: boolean;
}) {
  // Desde acá el checkout es siempre mensual.
  const precio = precioPara(plan, "mensual", conCodigo);
  const [pendiente, empezar] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <section aria-label="Tu elección">
      <div className="mk-card sus2-elegido">
        <div className="mk-col mk-gr1">
          <span className="mk-ey">Tu elección</span>
          <h2 className="mk-h3">{PLAN_LABEL[plan]}</h2>
          {yaUsoPrueba ? (
            <p className="mk-sub">${precio} al mes. Se cobra hoy, al confirmar el pago.</p>
          ) : (
            <p className="mk-sub">
              ${precio} al mes · {TRIAL_DAYS} días sin cobro · Cancelás cuando querás
            </p>
          )}
          <Aviso error>{error}</Aviso>
        </div>
        <button
          type="button"
          className="mk-btn"
          disabled={pendiente}
          onClick={() =>
            empezar(async () => {
              setError(null);
              const r = await elegirPlanAction(plan);
              if (r.ok && r.url) window.location.href = r.url;
              else setError(r.message ?? "No pudimos abrir el pago. Intentá de nuevo.");
            })
          }
        >
          {pendiente ? "Abriendo el pago…" : "Continuar al pago"}
        </button>
      </div>
    </section>
  );
}

/**
 * Deshace un cambio a un plan menor antes de que entre. La página lo monta siempre que pueda haber
 * uno, no solo cuando lo hay: al deshacerlo el botón se va, y el «Listo» tiene que quedar a la vista.
 */
export function SeguirEnPlanV2({ actual, programado }: { actual: Plan; programado: boolean }) {
  const router = useRouter();
  const [pendiente, empezar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);

  return (
    <>
      {programado ? (
        <button
          type="button"
          className="mk-pl"
          disabled={pendiente}
          onClick={() =>
            empezar(async () => {
              setError(null);
              setListo(null);
              const r = await cancelarBajadaAction();
              if (!r.ok) {
                setError(r.message ?? "No pudimos deshacer el cambio. Intentá de nuevo.");
                return;
              }
              setListo(r.message ?? `Listo: seguís en ${PLAN_LABEL[actual]}.`);
              router.refresh();
            })
          }
        >
          {pendiente ? "Deshaciendo…" : `Seguir en ${PLAN_LABEL[actual]}`}
        </button>
      ) : null}
      <Aviso>{programado ? null : listo}</Aviso>
      <Aviso error>{error}</Aviso>
    </>
  );
}

/** Abre el portal de Stripe: tarjeta, facturas y cancelación. */
export function FacturacionV2() {
  const [pendiente, empezar] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <button
        type="button"
        className="mk-pl"
        disabled={pendiente}
        onClick={() =>
          empezar(async () => {
            setError(null);
            const r = await abrirFacturacionAction();
            if (r.ok && r.url) window.location.href = r.url;
            else setError(r.message ?? "No pudimos abrir la facturación.");
          })
        }
      >
        {pendiente ? "Abriendo…" : "Facturación y método de pago"}
      </button>
      <Aviso error>{error}</Aviso>
    </>
  );
}
