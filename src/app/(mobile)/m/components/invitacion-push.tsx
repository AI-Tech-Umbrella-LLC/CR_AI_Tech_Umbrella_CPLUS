"use client";

/**
 * La invitación a los avisos push, después de anotar un gasto. Sin interfaz hasta que toca
 * ofrecerla: escucha el evento que emite RegistrarV2 al guardar bien un gasto y decide con la regla
 * pura (`lib/invitacion-push`).
 *
 * Espera a que la hoja de registrar termine de cerrarse antes de mirar si hay otra abierta o si el
 * aviso del ritmo está a la vista. El diálogo del sistema sale únicamente después de «Sí, avisame».
 *
 * La carga `InvitacionPushDiferida` aparte, solo con sesión y con la bandera prendida. Los estilos
 * de la hoja ya están: el evento solo sale de RegistrarV2, que los trae.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { pushEnabled } from "@/lib/flags";
import { activarPush, estadoDelTelefono, pushDisponible } from "@/lib/capacitor/push";
import { updateNotificationPrefAction } from "@/modules/account/api/actions";

import {
  CLAVE_INVITACION,
  EVENTO_GASTO_ANOTADO,
  INVITACION,
  debeOfrecerse,
  leerHistorial,
  trasAhoraNo,
  trasSi,
  type HistorialInvitacion,
} from "../lib/invitacion-push";
import { HojaV2, useAvisoV2 } from "./v2/hoja-v2";

/** Lo que tarda en irse la hoja de registrar (su resorte de 500 ms) y un margen. */
const ESPERA_TRAS_GUARDAR_MS = 700;

function leer(): HistorialInvitacion {
  try {
    return leerHistorial(localStorage.getItem(CLAVE_INVITACION));
  } catch {
    return leerHistorial(null);
  }
}

function guardar(h: HistorialInvitacion): void {
  try {
    localStorage.setItem(CLAVE_INVITACION, JSON.stringify(h));
  } catch {
    /* sin almacenamiento: puede volver a ofrecerse, nunca más de una vez por gasto */
  }
}

export function InvitacionPush({ userId }: { userId: string }) {
  const [abierta, setAbierta] = useState(false);
  const [aviso, avisar] = useAvisoV2();
  const abiertaRef = useRef(false);
  abiertaRef.current = abierta;

  useEffect(() => {
    if (!pushDisponible()) return;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    let vigente = true;

    const evaluar = async () => {
      if (abiertaRef.current) return;
      const telefono = await estadoDelTelefono(userId);
      if (!vigente) return;
      const ofrecer = debeOfrecerse({
        bandera: pushEnabled(),
        plugin: pushDisponible() !== null,
        telefono,
        historial: leer(),
        otraHoja: document.querySelector('[data-hoja-v2="abierta"]') !== null,
        avisoDelRitmo:
          document.documentElement.style.getPropertyValue("--m-aviso-ritmo").trim() !== "",
        ahora: Date.now(),
      });
      if (ofrecer) setAbierta(true);
    };

    const alAnotar = () => {
      clearTimeout(reloj);
      reloj = setTimeout(() => void evaluar(), ESPERA_TRAS_GUARDAR_MS);
    };
    window.addEventListener(EVENTO_GASTO_ANOTADO, alAnotar);
    return () => {
      vigente = false;
      clearTimeout(reloj);
      window.removeEventListener(EVENTO_GASTO_ANOTADO, alAnotar);
    };
  }, [userId]);

  // Cerrar la hoja, por donde sea, cuenta como «Ahora no».
  const ahoraNo = useCallback(() => {
    if (!abiertaRef.current) return;
    guardar(trasAhoraNo(leer(), Date.now()));
    setAbierta(false);
  }, []);

  const si = async () => {
    guardar(trasSi(leer()));
    setAbierta(false);
    const resultado = await activarPush(userId);
    if (resultado === "denegado") {
      return avisar("Activá las notificaciones de CARTERA+ en los ajustes del teléfono", "mal");
    }
    if (resultado === "fallo") return avisar("No se pudieron activar los avisos", "mal");
    // Dijo que sí: si la cuenta tenía el push apagado, el servidor no le mandaría nada.
    await updateNotificationPrefAction("push", true).catch(() => null);
    avisar("Listo: te avisamos en este teléfono");
  };

  return (
    <>
      <HojaV2 abierta={abierta} titulo={INVITACION.titulo} alCerrar={ahoraNo}>
        <p className="mk-note">{INVITACION.texto}</p>
        <div className="mk-col" style={{ gap: 8 }}>
          <button type="button" className="mk-btn" onClick={() => void si()}>
            {INVITACION.si}
          </button>
          <button type="button" className="mk-btn mk-sec" onClick={ahoraNo}>
            {INVITACION.no}
          </button>
        </div>
      </HojaV2>
      {aviso}
    </>
  );
}
