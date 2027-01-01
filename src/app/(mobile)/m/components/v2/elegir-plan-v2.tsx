"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";

import "../../mockup-v2.css";
import "../../mockup-v2-vivo.css";

import { Icon } from "@/components/ui/icon";
import { duracionDePrueba, renglonesDelPlan, tarjetaOfrecida } from "@/lib/billing/paywall-planes";
import { frasePrueba, tarjetasDelPeriodo, type Tarjeta } from "@/lib/billing/store-offerings";
import type { PaqueteOfertado } from "@/lib/capacitor/purchases";
import { tiersV2Enabled } from "@/lib/flags";
import { PLAN_LABEL, PLAN_PROMISE, planesEnVenta, type PaidPlan, type Periodo } from "@/lib/plan";
import { OFERTA_AL_PAGAR, ofertaPara } from "@/lib/planes/oferta-al-pagar";

import { useCompraDeTienda } from "../../(app)/sin-plan/usar-compra-de-tienda";
import { CerrarSesionForm } from "../cerrar-sesion-form";
import { BottomSheet } from "../form-kit";
import { IconoV2 } from "./pantalla-v2";

const AL: Record<Periodo, string> = { mensual: "al mes", anual: "al año" };

/**
 * La primera pantalla de una cuenta sin plan con las suscripciones abiertas: el mockup
 * `Primera-Vez.dc.html` del lienzo, aprobado por Memo el 25-dic-2026. Se elige una tarjeta y un
 * solo botón, siempre a la vista, abre la compra de la tienda.
 *
 * Reglas de tienda (Apple 3.1.1 / 3.1.2, Google Payments):
 *  · El precio es `product.priceString` tal cual lo da la tienda. Ningún precio nuestro.
 *  · La prueba se dice solo si la tienda se la da a esta persona, con lo que se cobra después.
 *  · Restaurar compras, Términos, Privacidad y la renovación automática, junto al botón.
 *  · Nada de Stripe ni de la web. En un navegador no hay compra: va lo que llegue en `children`
 *    («Ver planes»), que tampoco sale en el HTML del servidor.
 *
 * Antes de comprar Essential se ofrece Essential+, y antes de Essential+ se ofrece Pro, una sola
 * vez por compra (igual que la web, D7).
 */
export function ElegirPlanV2({
  userId,
  nombre,
  children,
}: {
  userId: string;
  nombre: string | null;
  children?: ReactNode;
}) {
  const tienda = useCompraDeTienda(userId);
  const { fase, ofertas, comprando, restaurando, ocupado, aviso, setAviso } = tienda;
  const [periodo, setPeriodo] = useState<Periodo>("mensual");
  const [plan, setPlan] = useState<PaidPlan | null>(null);
  // La oferta abierta: la tarjeta que se eligió y la que se ofrece en su lugar.
  const [oferta, setOferta] = useState<{
    elegida: Tarjeta<PaqueteOfertado>;
    ofrecida: Tarjeta<PaqueteOfertado>;
  } | null>(null);

  const tarjetas = tarjetasDelPeriodo(ofertas, periodo);
  const elegida = tarjetas.find((t) => t.plan === plan) ?? null;
  // Se promete la prueba en el encabezado solo si la tienda la da en todos los planes a la vista.
  const pruebas = tarjetas.map((t) => t.paquete.prueba);
  const prueba = pruebas.length > 0 && pruebas.every(Boolean) ? (pruebas[0] ?? null) : null;
  const anuales = tarjetasDelPeriodo(ofertas, "anual");
  // El menor de los ahorros: nunca se promete más de lo que ahorra el plan que se elija.
  const ahorro =
    anuales.length > 0 && anuales.every((t) => t.ahorro !== null)
      ? Math.min(...anuales.map((t) => t.ahorro ?? 0))
      : null;
  const nombreDeTienda = tienda.plataforma === "android" ? "Google Play" : "tu App Store";
  const conNombre = nombre ? `, ${nombre}` : "";

  const seguir = () => {
    if (!elegida) return setAviso("Tocá uno de los planes.");
    const ofrecida = tarjetaOfrecida(elegida.plan, tarjetas);
    if (ofrecida) return setOferta({ elegida, ofrecida });
    void tienda.suscribirme(elegida, periodo);
  };
  const decidirOferta = (o: Tarjeta<PaqueteOfertado>) => {
    setOferta(null);
    void tienda.suscribirme(o, periodo);
  };

  const lista = fase === "lista";
  return (
    <div className="mk-ph mk-app" data-primera-vez data-elegir-plan data-sin-plan>
      <main className="mk-sc" style={{ gap: 14 }}>
        <div className="mk-r mk-sp">
          <span className="mk-cp mk-l" aria-hidden="true">
            C<i>+</i>
          </span>
          <Link className="mk-lk mkv-enlace" href="/m/perfil">
            Mi cuenta
          </Link>
        </div>

        {fase === "activando" || fase === "pendiente" ? (
          <div className="mk-col" style={{ gap: 14, marginTop: 28 }} role="status">
            <h1 className="mk-h1" style={{ margin: 0 }}>
              {fase === "activando" ? "Estamos activando tu plan…" : "Tu compra se registró"}
            </h1>
            <p className="mk-sub" style={{ fontSize: 15 }}>
              {fase === "activando"
                ? "Son unos segundos. No cierres la app."
                : "El plan se activa en unos minutos."}
            </p>
            {fase === "pendiente" ? (
              <button type="button" className="mk-btn" onClick={() => void tienda.esperarPlan()}>
                Actualizar
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="mk-col" style={{ gap: 8 }}>
              <h1 className="mk-h1" style={{ margin: 0, fontSize: 27 }}>
                {lista && !prueba
                  ? `Elegí tu plan${conNombre}`
                  : `Tu cuenta está lista${conNombre}`}
              </h1>
              <p className="mk-sub" style={{ fontSize: 14.5 }}>
                {prueba
                  ? `Elegí un plan y probalo ${duracionDePrueba(prueba)}. Hoy no pagás nada.`
                  : lista
                    ? "Lo cancelás cuando querás."
                    : "Elegí un plan para empezar."}
              </p>
            </div>

            {lista && anuales.length > 0 ? (
              <div className="mk-r" style={{ gap: 6 }} role="group" aria-label="Período de pago">
                {(["mensual", "anual"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`mk-pl${periodo === p ? " mk-on" : ""}`}
                    aria-pressed={periodo === p}
                    disabled={ocupado}
                    onClick={() => setPeriodo(p)}
                  >
                    {p === "mensual"
                      ? "Mensual"
                      : ahorro !== null
                        ? `Anual, ahorrás ${ahorro} %`
                        : "Anual"}
                  </button>
                ))}
              </div>
            ) : null}

            {fase === "cargando" ? (
              <div
                className="mk-col"
                style={{ gap: 14 }}
                role="status"
                aria-label="Cargando planes"
              >
                {planesEnVenta(tiersV2Enabled()).map((p) => (
                  <div key={p} className="m-skel" style={{ height: 122 }} aria-hidden />
                ))}
              </div>
            ) : null}
            {fase === "sin-ofertas" ? (
              <p className="mk-card mk-sub" role="status">
                No pudimos cargar los planes. Intentá más tarde.
              </p>
            ) : null}
            {tarjetas.map((t) => (
              <button
                key={t.paquete.identifier}
                type="button"
                className="mk-card mkv-plan"
                aria-pressed={plan === t.plan}
                disabled={ocupado}
                onClick={() => {
                  setPlan(t.plan);
                  setAviso(null);
                }}
              >
                <span className="mk-r mk-sp" style={{ width: "100%" }}>
                  <b className="mkv-plan-nombre">{PLAN_LABEL[t.plan]}</b>
                  <span>
                    <b className="mk-num" style={{ fontSize: 17 }}>
                      {t.paquete.product.priceString}
                    </b>
                    <span className="mk-note"> {AL[periodo]}</span>
                  </span>
                </span>
                <span className="mk-sub mkv-plan-promesa">{PLAN_PROMISE[t.plan]}</span>
                {renglonesDelPlan(t.plan).map((r) => (
                  <span className="mk-r mkv-plan-renglon" key={r}>
                    <IconoV2 className="mk-s mk-tp">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </IconoV2>
                    <span className="mk-note">{r}</span>
                  </span>
                ))}
              </button>
            ))}

            {fase === "oculto" ? (
              <div className="mk-col mk-mt" style={{ gap: 8, paddingBottom: 14 }}>
                {children}
                <CerrarSesionForm>
                  <button
                    className="mk-lk mkv-enlace"
                    style={{ width: "100%", justifyContent: "center" }}
                    type="submit"
                  >
                    Cerrar sesión
                  </button>
                </CerrarSesionForm>
              </div>
            ) : (
              <div className="mk-col mkv-pie-plan">
                {aviso ? (
                  <p className="mk-note mk-c mkv-plan-aviso" role="alert">
                    {aviso}
                  </p>
                ) : null}
                {/* Arriba del botón y no al pie: ahí estaba la barra de la app, y un segundo toque en
                    «Flujo» al caer en esta pantalla restauraba compras. */}
                <div
                  className="mk-r mkv-pie-enlaces"
                  style={{ justifyContent: "center", flexWrap: "wrap", gap: "0 18px" }}
                >
                  <button
                    type="button"
                    className="mk-lk mkv-enlace"
                    disabled={ocupado || fase === "cargando"}
                    onClick={() => void tienda.restaurarCompras()}
                  >
                    {restaurando ? "Restaurando…" : "Restaurar compras"}
                  </button>
                  <Link className="mk-lk mkv-enlace" href="/terminos">
                    Términos
                  </Link>
                  <Link className="mk-lk mkv-enlace" href="/privacidad">
                    Privacidad
                  </Link>
                </div>
                {lista ? (
                  <>
                    <button
                      type="button"
                      className={`mk-btn${elegida ? "" : " mk-sec"}`}
                      disabled={ocupado}
                      onClick={seguir}
                    >
                      {comprando
                        ? "Abriendo la tienda…"
                        : !elegida
                          ? "Elegí un plan para seguir"
                          : elegida.paquete.prueba
                            ? `Empezar ${duracionDePrueba(elegida.paquete.prueba)} gratis`
                            : "Suscribirme"}
                    </button>
                    <p className="mk-note mk-c mkv-plan-letra">
                      {!elegida
                        ? prueba
                          ? "Vas a ver la fecha exacta del primer cobro antes de confirmar."
                          : "Vas a ver el precio final antes de confirmar."
                        : elegida.paquete.prueba
                          ? `Después, ${elegida.paquete.product.priceString} ${AL[periodo]}. Se renueva sola; para que no se cobre, cancelá en los ajustes de ${nombreDeTienda} al menos 24 horas antes de que termine la prueba.`
                          : `${elegida.paquete.product.priceString} ${AL[periodo]}. Se renueva sola hasta que la cancelés en los ajustes de ${nombreDeTienda}, al menos 24 horas antes del próximo cobro.`}
                    </p>
                  </>
                ) : null}
              </div>
            )}
          </>
        )}
      </main>

      {oferta ? (
        <HojaDeOferta
          elegida={oferta.elegida}
          ofrecida={oferta.ofrecida}
          por={AL[periodo]}
          onElegir={decidirOferta}
          onCerrar={() => setOferta(null)}
        />
      ) : null}
    </div>
  );
}

/**
 * La oferta al pagar dentro de la app: el plan de arriba con sus beneficios y dos botones, uno
 * por cada plan. Los precios son los de la tienda (`priceString`); nunca el precio con código de
 * la web. Cerrar la hoja no compra nada.
 */
function HojaDeOferta({
  elegida,
  ofrecida,
  por,
  onElegir,
  onCerrar,
}: {
  elegida: Tarjeta<PaqueteOfertado>;
  ofrecida: Tarjeta<PaqueteOfertado>;
  por: string;
  onElegir: (o: Tarjeta<PaqueteOfertado>) => void;
  onCerrar: () => void;
}) {
  const plan = ofertaPara(elegida.plan);
  if (!plan) return null;
  const textos = OFERTA_AL_PAGAR[plan];
  const prueba = ofrecida.paquete.prueba;
  return (
    <BottomSheet open onClose={onCerrar} title={textos.titulo}>
      <p style={{ margin: "0 0 10px", fontSize: 14, lineHeight: 1.5 }}>{textos.bajada}</p>
      <ul className="m-beneficios" style={{ margin: "0 0 14px" }}>
        {textos.beneficios.map((b) => (
          <li key={b}>
            <Icon name="check" width={2.6} />
            <span>{b}</span>
          </li>
        ))}
      </ul>
      <div style={{ marginBottom: 4 }}>
        <span style={{ fontWeight: 700, fontSize: 18 }}>
          {ofrecida.paquete.product.priceString}
        </span>{" "}
        <span className="muted" style={{ fontSize: 13 }}>
          {por}
        </span>
      </div>
      {prueba ? (
        <div className="muted" style={{ fontSize: 13 }}>
          {frasePrueba(prueba, ofrecida.paquete.product.priceString, por)}
        </div>
      ) : null}
      <button
        type="button"
        className="m-btn m-btn-block m-btn-primary"
        style={{ marginTop: 14 }}
        onClick={() => onElegir(ofrecida)}
      >
        Elegir {PLAN_LABEL[ofrecida.plan]}
      </button>
      <button
        type="button"
        className="m-btn m-btn-block m-btn-ghost"
        style={{ marginTop: 8 }}
        onClick={() => onElegir(elegida)}
      >
        Seguir con {PLAN_LABEL[elegida.plan]} · {elegida.paquete.product.priceString} {por}
      </button>
    </BottomSheet>
  );
}
