/**
 * /suscripcion — elegir plan, ver el estado de la cuenta y entrar a facturación.
 *
 * Es también el MURO: cuando una cuenta queda en `ninguno` —canceló, o quedó
 * huérfana porque el titular del hogar bajó de plan— el middleware la manda acá.
 * Por eso la página tiene que explicarse sola: alguien puede caer sin haber
 * pedido nada.
 *
 * Si la suscripción se compró en la app (App Store / Google Play, vía RevenueCat), acá no se
 * puede cambiar ni cancelar: la cobra Apple o Google. La página lo dice y no ofrece planes,
 * para no abrir un segundo cobro por Stripe a quien ya paga en la tienda.
 */
import { requireUser } from "@/lib/auth/session";
import { getEstadoSuscripcion } from "@/modules/account/services/subscription-service";
import { getCobroEnPantalla } from "@/modules/account/services/cobro-en-pantalla";
import { getDosSuscripciones } from "@/modules/account/services/dos-suscripciones";
import { estadoEnPantalla } from "@/modules/account/services/renovacion-en-pantalla";
import { stripeConfigurado } from "@/lib/billing/stripe";
import { fraseDeDosSuscripciones } from "@/lib/billing/dos-suscripciones";
import { textoDeCancelacion } from "@/lib/billing/subscription-detail-rules";
import { PlanesPicker } from "@/modules/account/components/planes-picker";
import { FacturacionButton } from "@/modules/account/components/facturacion-button";
import { SeguirEnPlanButton } from "@/modules/account/components/seguir-en-plan-button";
import { ContinuarPago } from "@/modules/account/components/continuar-pago";
import { esPlanEnVenta, PLAN_LABEL, TRIAL_DAYS, type PaidPlan } from "@/lib/plan";
import { tiersV2Enabled } from "@/lib/flags";

import { formatDateLong } from "@/lib/format";
export const dynamic = "force-dynamic";

function esPlanDePago(v: string | undefined): v is PaidPlan {
  return esPlanEnVenta(v, tiersV2Enabled());
}

function fecha(iso: string): string {
  return formatDateLong(iso);
}

export default async function SuscripcionPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; listo?: string; cancelado?: string }>;
}) {
  const { plan } = await searchParams;
  const user = await requireUser();
  const e = await getEstadoSuscripcion(user.id);
  const cobro = await getCobroEnPantalla(user.id, e);
  const enTienda = e.origen === "store";
  // Lo que se cuenta del plan: con la tienda y Stripe a la vez, la renovación del que cobra. Qué se
  // puede hacer lo sigue diciendo `e`.
  const v = await estadoEnPantalla(e);
  // Paga por la web y en la tienda, y las dos se renuevan: se dice, con dónde se cancela cada una.
  const dos = enTienda ? await getDosSuscripciones(e.plan) : null;
  const frase = dos ? fraseDeDosSuscripciones(dos) : null;
  const sinPlan = e.plan === "ninguno";
  // La misma regla que el checkout: la prueba gratis se da una sola vez.
  const cobraHoy = sinPlan && e.finDePrueba != null;
  // Ya paga por la web: subir de plan se cobra hoy, así que no se le promete la prueba.
  const yaPaga = e.origen === "stripe" && !e.enPrueba;
  // Lo pendiente es quedarse sin plan: canceló. No hay próximo cobro ni prueba que anunciar.
  const cancelo = v.planPendiente === "ninguno";
  // El plan que traía de la landing solo manda si todavía no tiene ninguno:
  // a alguien que ya paga no se le empuja un cambio que no pidió.
  const preelegido = sinPlan && esPlanDePago(plan) ? plan : null;

  return (
    <div className="page">
      <header style={{ marginBottom: 26 }}>
        <span className="ov">SUSCRIPCIÓN</span>
        <h1 style={{ margin: "8px 0 0" }}>
          {preelegido ? "Ya casi" : sinPlan ? "Elegí tu plan para seguir" : "Tu plan"}
        </h1>
        <p className="muted" style={{ marginTop: 8, maxWidth: "46em", lineHeight: 1.6 }}>
          {preelegido
            ? cobraHoy
              ? "Ya tenés tu cuenta. Falta un paso: la tarjeta."
              : "Ya tenés tu cuenta. Falta un paso: la tarjeta. No se cobra nada durante la prueba y podés cancelar antes sin que se cobre."
            : sinPlan
              ? "Tu cuenta no tiene una suscripción activa. Tus datos siguen acá, intactos: elegí un plan y volvés a donde estabas. Si preferís no seguir, desde Configuración podés descargar toda tu información."
              : tiersV2Enabled()
                ? "Todos los planes te ayudan a entender y organizar tus finanzas. Lo que cambia es cuántas personas entran en tu hogar, cuánto te acompaña My Agent C+ y si suman Crecimiento: inversiones, protección y patrimonio."
                : "Todos los planes te ayudan a entender y organizar tus finanzas. Lo que cambia es la profundidad con la que My Agent C+ puede conocerte, recordar tu historia y acompañar tus decisiones."}
        </p>
      </header>

      {preelegido ? (
        <div style={{ marginBottom: 26 }}>
          <ContinuarPago plan={preelegido} conCodigo={cobro.conCodigo} yaUsoPrueba={cobraHoy} />
        </div>
      ) : null}

      {v.origen === "store" ? (
        <div className="card card-pad" style={{ marginBottom: 24 }}>
          {frase ? (
            <p style={{ margin: 0, fontSize: 15 }}>
              Estás en <strong>{PLAN_LABEL[v.plan]}</strong>
              {v.tienda?.finDePeriodo ? ` · se renueva el ${fecha(v.tienda.finDePeriodo)}` : ""}
            </p>
          ) : (
            <>
              <p style={{ margin: 0, fontSize: 15 }}>
                Tu suscripción se gestiona desde la app (App Store / Google Play).
              </p>
              <p className="muted" style={{ margin: "8px 0 0", fontSize: 13.5 }}>
                Estás en <strong>{PLAN_LABEL[v.plan]}</strong>
                {!cancelo && v.tienda?.finDePeriodo
                  ? ` · se renueva el ${fecha(v.tienda.finDePeriodo)}`
                  : ""}
                .{" "}
                {cancelo ? "Para reactivarlo o cambiar de plan" : "Para cambiar de plan o cancelar"}
                , entrá a las suscripciones de{" "}
                {v.tienda?.plataforma === "android"
                  ? "Google Play"
                  : v.tienda?.plataforma === "ios"
                    ? "tu cuenta de Apple"
                    : "tu tienda"}
                .
              </p>
            </>
          )}
          {cancelo ? (
            <p className="muted" style={{ margin: "8px 0 0", fontSize: 13.5 }}>
              {textoDeCancelacion(v.cambiaEl, v.origen)}.
            </p>
          ) : v.planPendiente && v.cambiaEl ? (
            <p className="muted" style={{ margin: "8px 0 0", fontSize: 13.5 }}>
              Programado: pasás a <strong>{PLAN_LABEL[v.planPendiente]}</strong> el{" "}
              {fecha(v.cambiaEl)}. Hasta entonces conservás todo lo de tu plan actual.
            </p>
          ) : null}
          {frase ? (
            <>
              <p style={{ margin: "8px 0 0", fontSize: 13.5, maxWidth: "46em", lineHeight: 1.6 }}>
                {frase.antes}«Facturación y método de pago»{frase.despues}
              </p>
              <div style={{ marginTop: 14 }}>
                <FacturacionButton />
              </div>
            </>
          ) : null}
        </div>
      ) : !sinPlan ? (
        <div className="card card-pad" style={{ marginBottom: 24 }}>
          <p style={{ margin: 0, fontSize: 15 }}>
            Estás en <strong>{PLAN_LABEL[v.plan]}</strong>
            {cancelo
              ? ""
              : v.enPrueba && v.finDePrueba
                ? ` · en prueba hasta el ${fecha(v.finDePrueba)}`
                : v.finDePeriodo
                  ? ` · próximo cobro el ${fecha(v.finDePeriodo)}`
                  : ""}
          </p>
          {cancelo ? (
            <p className="muted" style={{ margin: "8px 0 0", fontSize: 13.5 }}>
              {textoDeCancelacion(v.cambiaEl, v.origen)}.
              {v.origen === "stripe"
                ? " Si cambiás de idea, reactivalo en «Facturación y método de pago»."
                : ""}
            </p>
          ) : v.planPendiente && v.cambiaEl ? (
            <p className="muted" style={{ margin: "8px 0 0", fontSize: 13.5 }}>
              Programado: pasás a <strong>{PLAN_LABEL[v.planPendiente]}</strong> el{" "}
              {fecha(v.cambiaEl)}. Hasta entonces conservás todo lo de tu plan actual.
            </p>
          ) : null}
          {frase ? (
            <p style={{ margin: "8px 0 0", fontSize: 13.5, maxWidth: "46em", lineHeight: 1.6 }}>
              {frase.antes}«Facturación y método de pago»{frase.despues}
            </p>
          ) : null}
          {cancelo || enTienda ? null : (
            <SeguirEnPlanButton actual={v.plan} programado={v.planPendiente != null} />
          )}
          <div style={{ marginTop: 14 }}>
            <FacturacionButton />
          </div>
        </div>
      ) : null}

      {enTienda ? null : stripeConfigurado() ? (
        <PlanesPicker actual={e.plan} programado={e.planPendiente != null} cobro={cobro} />
      ) : (
        <div className="card card-pad">
          <p style={{ margin: 0 }}>
            El cobro todavía no está habilitado en este entorno. Escribinos y te ayudamos a activar
            tu cuenta.
          </p>
        </div>
      )}

      {enTienda || yaPaga ? null : cobraHoy ? (
        <p className="muted" style={{ fontSize: 12.5, marginTop: 22 }}>
          Ya usaste la prueba gratis: el plan se cobra al confirmar el pago. Cancelás cuando querás.
        </p>
      ) : (
        <p className="muted" style={{ fontSize: 12.5, marginTop: 22 }}>
          {TRIAL_DAYS} días de prueba · No se cobra hasta el día {TRIAL_DAYS + 1} · Cancelás cuando
          querás
        </p>
      )}
    </div>
  );
}
