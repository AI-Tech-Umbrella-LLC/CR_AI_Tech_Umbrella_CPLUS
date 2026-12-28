"use client";

/**
 * El aviso del ritmo en el cliente: lo consulta al montar y lo VUELVE a consultar cuando la app o
 * la pestaña regresa después de estar oculta al menos un minuto (`debeReevaluar`). Lo comparten
 * el pop-up web y el móvil, que solo ponen el marcado y la voz.
 *
 * Señales del regreso: `visibilitychange` siempre, y además las que aporte quien llama en
 * `cicloNativo` (el móvil pasa pause/resume de la app nativa). Este archivo NO importa
 * `app-lock.ts`: la web no tiene por qué cargar el puente de Capacitor. Las dos señales pasan por
 * la misma regla —la primera que llega consume la salida—, así que un regreso que dispara las dos
 * consulta una sola vez. Con una consulta en vuelo no sale otra.
 *
 * Sin temporizadores ni consultas al navegar. Si la consulta falla (sin red) queda lo que había en
 * pantalla: sin log y sin reintento.
 *
 * Va por GET y no por una acción de servidor: ver `lectura-propia.ts`.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { leerPropio } from "@/lib/lectura-propia";
import type { RhythmSnapshot } from "@/lib/rhythm/actions";
import { debeReevaluar, sePuedePintar } from "@/lib/rhythm/reanudar";

/** Suscribe la salida y el regreso de la app nativa. Devuelve cómo desuscribirse. */
export type SuscribirCicloNativo = (alSalir: () => void, alVolver: () => void) => () => void;

export function useAvisoRitmo<T>(opts: {
  /** Traduce el estado al aviso a pintar. Estable (función de módulo). */
  elegir: (snap: RhythmSnapshot) => T | null;
  /** Desde dónde se consulta: viaja SOLO en las consultas al volver, para el día activo. */
  superficie: "m" | "web";
  /** Estable (función de módulo). */
  cicloNativo?: SuscribirCicloNativo;
}): {
  aviso: T | null;
  setAviso: (a: T | null) => void;
  /**
   * Envuelve el silenciado de una respuesta. Marca la respuesta en el reloj y cuenta el
   * silenciado en vuelo, para que una consulta que no lo vio no reviva el aviso.
   */
  responder: <R>(silenciar: () => Promise<R>) => Promise<R>;
} {
  const { elegir, superficie, cicloNativo } = opts;
  const [aviso, setAviso] = useState<T | null>(null);

  const vivo = useRef(false);
  const reloj = useRef(0);
  const ultimaRespuesta = useRef<number | null>(null);
  const silenciosEnVuelo = useRef(0);
  const ocultoDesde = useRef<number | null>(null);
  const enVuelo = useRef(false);

  // `regreso`: la consulta de un regreso lleva la superficie (cuenta como día activo); la de
  // montaje va vacía, porque ese día ya lo registró el layout.
  const consultar = useCallback(
    (regreso: string) => {
      if (enVuelo.current) return;
      enVuelo.current = true;
      const inicio = ++reloj.current;
      const enVueloAlIniciar = silenciosEnVuelo.current;
      leerPropio<RhythmSnapshot>("/api/ritmo" + regreso)
        .then((snap) => {
          if (!vivo.current) return;
          // Sin estado (sesión vencida, error) no hay aviso que pintar.
          const siguiente = snap && elegir(snap);
          const pintable = sePuedePintar({
            hayAviso: siguiente !== null,
            consultaIniciada: inicio,
            silenciosEnVueloAlIniciar: enVueloAlIniciar,
            ultimaRespuesta: ultimaRespuesta.current,
          });
          if (pintable) setAviso(siguiente);
        })
        .catch(() => {
          // best-effort: queda lo que había. Nunca rompe la pantalla en la que está montado.
        })
        .finally(() => {
          enVuelo.current = false;
        });
    },
    [elegir],
  );

  useEffect(() => {
    vivo.current = true;
    consultar("");

    // La primera señal de salida fija el momento; la primera de regreso lo consume.
    const alSalir = () => {
      if (ocultoDesde.current === null) ocultoDesde.current = Date.now();
    };
    const alVolver = () => {
      const desde = ocultoDesde.current;
      ocultoDesde.current = null;
      if (debeReevaluar(desde, Date.now())) consultar("?desde=" + superficie);
    };
    const alCambiarVisibilidad = () => {
      if (document.visibilityState === "hidden") alSalir();
      else if (document.visibilityState === "visible") alVolver();
    };
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    const quitarNativo = cicloNativo?.(alSalir, alVolver);

    return () => {
      vivo.current = false;
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      quitarNativo?.();
    };
  }, [consultar, cicloNativo, superficie]);

  const responder = useCallback(<R>(silenciar: () => Promise<R>): Promise<R> => {
    ultimaRespuesta.current = ++reloj.current;
    silenciosEnVuelo.current += 1;
    return silenciar().finally(() => {
      silenciosEnVuelo.current -= 1;
    });
  }, []);

  return { aviso, setAviso, responder };
}
