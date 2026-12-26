"use client";

import Link from "next/link";

import { useEnNavegador } from "@/lib/capacitor/use-en-navegador";

import { MContentCard, MDataRow, MSectionHeader } from "./content-kit";

const RUTA_DEL_PLAN = "/suscripcion";

/**
 * «Ver planes» del panel bloqueado y de `/m/sin-plan`, para quien no paga en la tienda. En la app
 * queda el texto; sin texto, no pinta nada.
 */
export function VerPlanesNavegador({ textoEnLaApp }: { textoEnLaApp?: string }) {
  if (!useEnNavegador()) {
    if (!textoEnLaApp) return null;
    return (
      <p className="muted" style={{ margin: "16px 0 0", fontSize: 13 }}>
        {textoEnLaApp}
      </p>
    );
  }
  return (
    <Link
      href={RUTA_DEL_PLAN}
      className="m-btn m-btn-block m-btn-primary"
      style={{ marginTop: 16 }}
    >
      Ver planes
    </Link>
  );
}

/** «Plan y facturación» en la Cuenta de siempre. En la app no pinta nada. */
export function PlanYFacturacion() {
  if (!useEnNavegador()) return null;
  return (
    <>
      <MSectionHeader title="Suscripción" />
      <MContentCard style={{ marginBottom: 14 }}>
        <MDataRow title="Plan y facturación" chevron href={RUTA_DEL_PLAN} />
      </MContentCard>
    </>
  );
}

/** La misma fila en la Cuenta v2, con las clases del mockup. En la app no pinta nada. */
export function PlanYFacturacionV2() {
  if (!useEnNavegador()) return null;
  return (
    <div className="mk-card" style={{ padding: "0 16px" }}>
      <Link className="mk-row" href={RUTA_DEL_PLAN}>
        <div className="mk-t">
          <b>Plan y facturación</b>
        </div>
        <svg className="mk-ic mk-s mk-tm" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </Link>
    </div>
  );
}
