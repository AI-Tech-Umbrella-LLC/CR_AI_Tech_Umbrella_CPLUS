"use client";

/**
 * POP-UP DEL RITMO DEL MES (móvil). Paridad de contenido con la web
 * (components/layout/rhythm-nudge.tsx): mismo estado, mismo copy, misma prioridad de UN
 * aviso a la vez. Lo que cambia es la voz —es-MX de "tú", no voseo— y la forma: acá es
 * una tarjeta anclada abajo, sobre el Fab, en vez de una flotante de escritorio.
 *
 * Consume EXACTAMENTE las mismas Server Actions que la web
 * (getRhythmStateAction / dismissRhythmNudgeAction): cero backend nuevo. Descartarlo en
 * el teléfono también lo silencia en la web, porque el silencio vive en
 * `notification_log`, no en el dispositivo.
 *
 * Importa de `@/lib/rhythm/engine` y `.../nudge-copy` (puros), nunca del barrel
 * `@/lib/rhythm` — ese arrastra `server-only` y rompe el build de cliente.
 */
import { useTransition } from "react";
import { useRouter } from "next/navigation";

import { Icon } from "@/components/ui/icon";
import { vibrar } from "@/lib/capacitor/haptica";
import { nombreMes } from "@/lib/rhythm/engine";
import {
  copyVentana,
  copyCierre,
  copyRegistroDiario,
  elegirNudge,
  avisosDisponibles,
  RUTA_MOVIL,
  type NudgeCopy,
} from "@/lib/rhythm/nudge-copy";
import { useAltoEnVariable } from "../lib/alto-en-variable";
import { isNativeApp, onAppPause, onAppResume } from "../lib/app-lock";
import { dismissRhythmNudgeAction, type RhythmSnapshot } from "@/lib/rhythm/actions";
import { useAvisoRitmo } from "@/lib/rhythm/use-aviso-ritmo";

function elegir(snap: RhythmSnapshot): NudgeCopy | null {
  const s = snap.state;
  if (!s) return null;
  const mes = nombreMes(s.period.month);
  // La disponibilidad sale del helper compartido: el servidor registra con él qué aviso se mostró.
  const d = avisosDisponibles(s);
  return elegirNudge({
    ventana: d.ventana
      ? copyVentana({
          voz: "tu",
          mes,
          diasRestantes: s.ventana.diasRestantes,
          sobresConPresupuesto: s.sobresConPresupuesto,
        })
      : null,
    cierre: d.cierre
      ? copyCierre({ voz: "tu", mes, pendientes: (s.cierre ?? []).map((p) => p.texto) })
      : null,
    diario: d.diario ? copyRegistroDiario("tu") : null,
  });
}

/**
 * Salida y regreso de la app nativa, además de `visibilitychange`: el WebView no siempre avisa
 * que quedó oculto. pause/resume de `app-lock.ts` y no appStateChange, por lo mismo que el
 * candado (ver el comentario de `onAppPause`). Fuera de la app nativa no se suscribe nada.
 * Mismo cuidado que AppLockOverlay al desmontar: un handle que llega tarde también se quita.
 */
function cicloNativo(alSalir: () => void, alVolver: () => void): () => void {
  if (!isNativeApp()) return () => {};
  const handles: { remove: () => Promise<void> }[] = [];
  let removed = false;
  const keep = (h: { remove: () => Promise<void> }) => {
    if (removed) void h.remove();
    else handles.push(h);
  };
  void (async () => {
    try {
      keep(await onAppPause(alSalir));
      keep(await onAppResume(alVolver));
    } catch {
      // Sin el plugin queda `visibilitychange`.
    }
  })();
  return () => {
    removed = true;
    for (const h of handles) void h.remove();
  };
}

export function MobileRhythmNudge() {
  const router = useRouter();
  // Consulta al montar y otra vez al volver a la app tras un minuto fuera (ver el hook).
  const {
    aviso: nudge,
    setAviso: setNudge,
    responder,
  } = useAvisoRitmo({
    elegir,
    superficie: "m",
    cicloNativo,
  });
  const [, startTransition] = useTransition();
  // El aviso flota fijo sobre el botón de crear y mide lo que su texto pida. Publica su alto para
  // que una pantalla del shell v2 deje ese lugar al final (`mockup-v2-vivo.css`); sin el shell v2
  // nadie lee la variable.
  const caja = useAltoEnVariable<HTMLDivElement>("--m-aviso-ritmo", nudge !== null);

  if (!nudge) return null;

  const silenciar = (kind: string, respuesta: "cta" | "descartar" | "cerrar") => {
    startTransition(async () => {
      try {
        await responder(() => dismissRhythmNudgeAction(kind, respuesta));
      } catch {
        // Si falla, reaparece en la próxima carga. Es un recordatorio, no un dato.
      }
    });
  };

  // La X y el botón secundario hacen lo mismo en pantalla, pero son respuestas distintas: la
  // métrica de avisos separa «lo cerró» de «lo descartó» (en el diario, «Hoy no gasté»).
  const salir = (respuesta: "cerrar" | "descartar") => {
    const kind = nudge.kind;
    setNudge(null); // optimista: la X tiene que sentirse inmediata
    silenciar(kind, respuesta);
  };
  const cerrar = () => salir("cerrar");
  const descartar = () => {
    // Solo «Hoy no gasté» es una respuesta; en los otros avisos este botón es «Ahora no» o «Después».
    if (nudge.kind === "registro_diario") vibrar("toque");
    salir("descartar");
  };

  const ir = () => {
    const href = RUTA_MOVIL[nudge.kind];
    silenciar(nudge.kind, "cta"); // tocar el CTA también lo silencia: ya cumplió su función
    setNudge(null);
    router.push(href);
  };

  return (
    <div className="m-rhythm-nudge card" role="status" aria-live="polite" ref={caja}>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <span style={{ color: "var(--accent)", flex: "none", marginTop: 1 }} aria-hidden>
          <Icon name="bell" width={2.4} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13.5, fontWeight: 650, lineHeight: 1.35 }}>{nudge.titulo}</div>
          <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.5, margin: "4px 0 0" }}>
            {nudge.cuerpo}
          </p>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="Cerrar aviso"
          style={{ flex: "none", width: 28, height: 28 }}
          onClick={cerrar}
        >
          <Icon name="x" width={2.2} />
        </button>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button
          type="button"
          className="m-btn m-btn-secondary"
          style={{ flex: 1 }}
          onClick={descartar}
        >
          {nudge.descartar}
        </button>
        <button type="button" className="m-btn m-btn-primary" style={{ flex: 1 }} onClick={ir}>
          {nudge.cta}
        </button>
      </div>
    </div>
  );
}
