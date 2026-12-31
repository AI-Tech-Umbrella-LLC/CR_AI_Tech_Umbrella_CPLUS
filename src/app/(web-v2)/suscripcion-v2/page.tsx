/**
 * `/suscripcion` en la web v2: los mismos estados, datos, textos y acciones que
 * `(dashboard)/suscripcion/page.tsx`, con las piezas del UI nuevo. Mientras la bandera exista, un
 * cambio de estado o de texto va en las dos (lo comprueba `tests/unit/suscripcion-v2.test.tsx`).
 */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { CerrarSesionForm } from "@/app/(mobile)/m/components/cerrar-sesion-form";
import { PantallaV2 } from "@/app/(mobile)/m/components/v2/pantalla-v2";
import { requireUser } from "@/lib/auth/session";
import { stripeConfigurado } from "@/lib/billing/stripe";
import { fraseDeDosSuscripciones, type DosSuscripciones } from "@/lib/billing/dos-suscripciones";
import { textoDeCancelacion } from "@/lib/billing/subscription-detail-rules";
import { altasAbiertas, tiersV2Enabled, webV2Enabled } from "@/lib/flags";
import { formatDateLong } from "@/lib/format";
import { esPlanEnVenta, PLAN_LABEL, TRIAL_DAYS } from "@/lib/plan";
import { getCobroEnPantalla } from "@/modules/account/services/cobro-en-pantalla";
import { getDosSuscripciones } from "@/modules/account/services/dos-suscripciones";
import { estadoEnPantalla } from "@/modules/account/services/renovacion-en-pantalla";
import {
  getEstadoSuscripcion,
  type EstadoSuscripcion,
} from "@/modules/account/services/subscription-service";

import { ContinuarPagoV2, FacturacionV2, SeguirEnPlanV2, TarjetasDePlanV2 } from "./acciones-v2";
import { leerPlanEfectivo } from "./plan-efectivo";
import "./suscripcion-v2.css";

export const dynamic = "force-dynamic";

export default async function SuscripcionV2Page({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  if (!webV2Enabled()) notFound();
  const { plan } = await searchParams;
  const user = await requireUser();
  const [e, efectivo] = await Promise.all([getEstadoSuscripcion(user.id), leerPlanEfectivo()]);
  const v2 = tiersV2Enabled();
  const sinPlan = e.plan === "ninguno";
  const enTienda = e.origen === "store";
  // Sin acceso a la app: ni plan propio ni heredado del hogar. Va sin barra (la quita el
  // layout), pero con la flecha: Cuenta sí abre, y ahí se descargan los datos.
  const sinAcceso = efectivo === "ninguno";
  // Con las suscripciones cerradas tampoco se venden en la web.
  if (sinAcceso && sinPlan && !altasAbiertas()) redirect("/m/sin-plan");
  // A quien ya paga no se le empuja un cambio que no pidió.
  const preelegido = sinPlan && esPlanEnVenta(plan, v2) ? plan : null;
  const cobro = await getCobroEnPantalla(user.id, e);
  // Lo que se cuenta del plan: con la tienda y Stripe a la vez, la renovación del que cobra. Qué se
  // puede hacer lo sigue diciendo `e`.
  const visto = await estadoEnPantalla(e);
  // Paga por la web y en la tienda, y las dos se renuevan: se dice, con dónde se cancela cada una.
  const dos = enTienda ? await getDosSuscripciones(e.plan) : null;
  // La misma regla que el checkout: la prueba gratis se da una sola vez.
  const cobraHoy = sinPlan && e.finDePrueba != null;
  // Ya paga por la web: subir de plan se cobra hoy, así que no se le promete la prueba.
  const yaPaga = e.origen === "stripe" && !e.enPrueba;

  return (
    <PantallaV2
      ojo="Suscripción"
      titulo="Tu plan"
      cabecera={
        <div className="mk-r" style={{ gap: 12 }}>
          <Link className="mk-ib" href="/m/perfil" aria-label="Volver a Cuenta">
            <svg className="mk-ic" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </Link>
          <div>
            <div className="mk-ey">Suscripción</div>
            <h1 className="mk-h1">
              {preelegido ? "Ya casi" : sinPlan ? "Elegí tu plan para seguir" : "Tu plan"}
            </h1>
          </div>
        </div>
      }
    >
      <p className="mk-sub sus2-intro">
        {preelegido
          ? cobraHoy
            ? "Ya tenés tu cuenta. Falta un paso: la tarjeta."
            : "Ya tenés tu cuenta. Falta un paso: la tarjeta. No se cobra nada durante la prueba y podés cancelar antes sin que se cobre."
          : sinPlan
            ? "Tu cuenta no tiene una suscripción activa. Tus datos siguen acá, intactos: elegí un plan y volvés a donde estabas. Si preferís no seguir, desde Configuración podés descargar toda tu información."
            : v2
              ? "Todos los planes te ayudan a entender y organizar tus finanzas. Lo que cambia es cuántas personas entran en tu hogar, cuánto te acompaña My Agent C+ y si suman Crecimiento: inversiones, protección y patrimonio."
              : "Todos los planes te ayudan a entender y organizar tus finanzas. Lo que cambia es la profundidad con la que My Agent C+ puede conocerte, recordar tu historia y acompañar tus decisiones."}
      </p>

      {preelegido ? (
        <ContinuarPagoV2 plan={preelegido} conCodigo={cobro.conCodigo} yaUsoPrueba={cobraHoy} />
      ) : null}

      {enTienda || !sinPlan ? <EstadoDeCuenta e={visto} conDeshacer={!enTienda} dos={dos} /> : null}

      {enTienda ? null : stripeConfigurado() ? (
        <TarjetasDePlanV2 actual={e.plan} programado={e.planPendiente != null} cobro={cobro} />
      ) : (
        <section>
          <div className="mk-card">
            <p>
              El cobro todavía no está habilitado en este entorno. Escribinos y te ayudamos a
              activar tu cuenta.
            </p>
          </div>
        </section>
      )}

      {enTienda || yaPaga ? null : cobraHoy ? (
        <p className="mk-sub">
          Ya usaste la prueba gratis: el plan se cobra al confirmar el pago. Cancelás cuando querás.
        </p>
      ) : (
        <p className="mk-sub">
          {TRIAL_DAYS} días de prueba · No se cobra hasta el día {TRIAL_DAYS + 1} · Cancelás cuando
          querás
        </p>
      )}

      {sinAcceso ? (
        <CerrarSesionForm style={{ display: "flex", justifyContent: "center" }}>
          <button className="mk-pl" type="submit">
            Cerrar sesión
          </button>
        </CerrarSesionForm>
      ) : null}
    </PantallaV2>
  );
}

/** «Estás en Essential · próximo cobro el…», el cambio programado y la facturación. */
function EstadoDeCuenta({
  e,
  conDeshacer,
  dos,
}: {
  e: EstadoSuscripcion;
  conDeshacer: boolean;
  dos: DosSuscripciones | null;
}) {
  const frase = dos ? fraseDeDosSuscripciones(dos) : null;
  const enTienda = e.origen === "store";
  // Lo pendiente es quedarse sin plan: canceló. No hay próximo cobro ni prueba que anunciar.
  const cancelo = e.planPendiente === "ninguno";
  return (
    <section aria-label="Estado de tu suscripción">
      <div className="mk-card">
        {enTienda && frase ? (
          <p>
            Estás en <strong>{PLAN_LABEL[e.plan]}</strong>
            {e.tienda?.finDePeriodo
              ? ` · se renueva el ${formatDateLong(e.tienda.finDePeriodo)}`
              : ""}
          </p>
        ) : enTienda ? (
          <>
            <p>Tu suscripción se gestiona desde la app (App Store / Google Play).</p>
            <p className="mk-sub">
              Estás en <strong>{PLAN_LABEL[e.plan]}</strong>
              {!cancelo && e.tienda?.finDePeriodo
                ? ` · se renueva el ${formatDateLong(e.tienda.finDePeriodo)}`
                : ""}
              . {cancelo ? "Para reactivarlo o cambiar de plan" : "Para cambiar de plan o cancelar"}
              , entrá a las suscripciones de{" "}
              {e.tienda?.plataforma === "android"
                ? "Google Play"
                : e.tienda?.plataforma === "ios"
                  ? "tu cuenta de Apple"
                  : "tu tienda"}
              .
            </p>
          </>
        ) : (
          <p>
            Estás en <strong>{PLAN_LABEL[e.plan]}</strong>
            {cancelo
              ? ""
              : e.enPrueba && e.finDePrueba
                ? ` · en prueba hasta el ${formatDateLong(e.finDePrueba)}`
                : e.finDePeriodo
                  ? ` · próximo cobro el ${formatDateLong(e.finDePeriodo)}`
                  : ""}
          </p>
        )}
        {cancelo ? (
          <p className="mk-sub">
            {textoDeCancelacion(e.cambiaEl, e.origen)}.
            {e.origen === "stripe"
              ? " Si cambiás de idea, reactivalo en «Facturación y método de pago»."
              : ""}
          </p>
        ) : e.planPendiente && e.cambiaEl ? (
          <p className="mk-sub">
            Programado: pasás a <strong>{PLAN_LABEL[e.planPendiente]}</strong> el{" "}
            {formatDateLong(e.cambiaEl)}. Hasta entonces conservás todo lo de tu plan actual.
          </p>
        ) : null}
        {frase ? (
          <p className="mk-sub" style={{ color: "var(--text)" }}>
            {frase.antes}«Facturación y método de pago»{frase.despues}
          </p>
        ) : null}
        {enTienda && !frase ? null : (
          <div className="sus2-botones">
            {cancelo || !conDeshacer ? null : (
              <SeguirEnPlanV2 actual={e.plan} programado={e.planPendiente != null} />
            )}
            <FacturacionV2 />
          </div>
        )}
      </div>
    </section>
  );
}
