"use client";

/**
 * Botón Atrás de Android. No renderiza nada: solo registra el listener nativo.
 *
 * Sin listener, Capacitor hace `history.back()` o cierra la app, y eso se equivoca en
 * tres situaciones: con una hoja o el menú abiertos navega por detrás en vez de
 * cerrarlos; en /m se sale sin aviso, perdiendo lo que hubiera a medio escribir; y con
 * el candado biométrico puesto navega DEBAJO del candado, así que al desbloquear
 * aparece otra pantalla. Registrar un listener desactiva ese comportamiento por
 * defecto y deja la decisión acá.
 *
 * El orden es el que espera quien usa un teléfono Android:
 *  1. Si hay algo encima, Atrás lo cierra. Solo lo de más arriba.
 *  2. Si no, Atrás es Atrás: vuelve en el historial, o al inicio si no hay a dónde.
 *  3. Ya en el inicio, salir exige confirmación: dos toques en menos de dos segundos.
 * Los pasos 2 y 3 los decide `decidirAtras` (lib/android-atras.ts). El inicio es `/m`
 * con sesión y `/m/login` en las pantallas sin ella.
 *
 * Se monta UNA sola vez, en el layout raíz de /m, para que cubra también el login y nunca
 * haya dos listeners "backButton" a la vez: Capacitor avisa a todos, y dos harían dos
 * pasos por toque. Por eso tampoco depende de la ruta: la lee de un ref en cada toque.
 *
 * Solo Android. En iOS no hay botón Atrás, y `exitApp()` ahí es causal de rechazo.
 */
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

import {
  capacitorApp,
  capacitorPlatform,
  isCapacitor,
  type PluginListenerHandle,
} from "@/lib/capacitor/native";

import { useToast } from "./form-kit/toast";
import { decidirAtras } from "../lib/android-atras";
import { closeTopOverlay } from "../lib/overlay-stack";

export function AndroidBackHandler() {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();

  // Espejos: el listener nativo se registra UNA vez y sobrevive a los cambios de ruta.
  // Sin estos refs leería el pathname del primer render y creería estar siempre ahí.
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const ultimoToqueRef = useRef(0);

  useEffect(() => {
    if (!isCapacitor() || capacitorPlatform() !== "android") return;
    const app = capacitorApp();
    if (!app) return;

    // addListener es asíncrono: si el componente se desmonta mientras resuelve, el handle
    // llega cuando ya no hay a quién avisar. `desmontado` lo retira igual.
    let handle: PluginListenerHandle | null = null;
    let desmontado = false;

    void (async () => {
      const h = await app.addListener("backButton", (e) => {
        if (closeTopOverlay()) return;

        const ahora = Date.now();
        const accion = decidirAtras({
          pathname: pathnameRef.current,
          canGoBack: e.canGoBack,
          msDesdeUltimoToque: ahora - ultimoToqueRef.current,
        });
        switch (accion.tipo) {
          case "atras":
            router.back();
            return;
          case "ir":
            router.replace(accion.destino);
            return;
          case "salir":
            void app.exitApp();
            return;
          case "avisar-salida":
            ultimoToqueRef.current = ahora;
            toastRef.current.show("Tocá de nuevo para salir", "info");
        }
      });
      if (desmontado) void h.remove();
      else handle = h;
    })();

    return () => {
      desmontado = true;
      void handle?.remove();
    };
  }, [router]);

  return null;
}
