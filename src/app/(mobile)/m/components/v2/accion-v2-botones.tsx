"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

// Rutas directas y NO el barrel de actions: éste es un componente de cliente, y el barrel
// re-exporta los servicios ("server-only").
import { dismissAction, markActionDone, snoozeAction } from "@/modules/actions/api/actions";
import { proximoRecordatorio } from "@/modules/actions/components/action-buttons";
import type { ActionImpact } from "@/modules/actions/types";

import { dejarAviso } from "./aviso-pendiente-v2";
import { useAvisoV2 } from "./hoja-v2";

/**
 * Los botones del detalle de una acción. Los dos del mockup —el principal y «Ahora no»— y, debajo,
 * las dos decisiones que la app ya registraba y el mockup no dibuja: que ya se hizo y que no
 * sirve. Van como píldoras del mismo mockup para no inventar un control.
 */
export function AccionV2Botones({
  clave,
  impacto,
  insightId,
  paso,
  href,
}: {
  clave: string;
  impacto: ActionImpact;
  insightId?: string;
  /** El botón principal: el verbo con su objeto («Programar el abono»). */
  paso: string;
  /** La pantalla donde la acción se hace. */
  href: string;
}) {
  const router = useRouter();
  // El aviso del mockup (`toast`). Lo que salió bien lleva a la lista, y lo avisa ella.
  const [aviso, avisar] = useAvisoV2();
  const [pendiente, iniciar] = useTransition();

  const decidir = (fn: () => Promise<{ ok: boolean; message?: string }>, exito: string) =>
    iniciar(async () => {
      const res = await fn();
      if (!res.ok) return avisar(res.message ?? "No se pudo guardar. Probá de nuevo.", "mal");
      dejarAviso(exito);
      router.replace("/m/mis-acciones");
      router.refresh();
    });

  return (
    <>
      <Link className="mk-btn" href={href}>
        {paso}
      </Link>
      <button
        type="button"
        className="mk-btn mk-sec"
        disabled={pendiente}
        onClick={() =>
          decidir(
            () => snoozeAction(clave, proximoRecordatorio(new Date())),
            "Te la recuerdo pronto.",
          )
        }
      >
        Ahora no
      </button>
      <div className="mk-r" style={{ justifyContent: "center" }}>
        <button
          type="button"
          className="mk-pl"
          disabled={pendiente}
          onClick={() => decidir(() => markActionDone(clave, impacto), "Anotado. Bien ahí.")}
        >
          Ya lo hice
        </button>
        <button
          type="button"
          className="mk-pl"
          disabled={pendiente}
          onClick={() =>
            decidir(() => dismissAction(clave, insightId), "Listo, no te la vuelvo a proponer.")
          }
        >
          No me sirve
        </button>
      </div>
      {aviso}
    </>
  );
}
