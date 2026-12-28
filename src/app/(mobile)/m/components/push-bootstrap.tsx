"use client";

/**
 * Avisos push al abrir la app (solo app nativa, con la bandera y el plugin). No pinta nada.
 *
 *  · Vuelve a registrar el teléfono si la persona ya dijo que sí acá (`refrescarPush`): los tokens
 *    cambian. Nunca pregunta nada.
 *  · Escucha el toque sobre un aviso y abre su pantalla. El plugin guarda ese toque hasta que haya
 *    un listener, así que también cubre abrir la app cerrada desde un aviso.
 *  · Registra ese toque (`push_abierto`) sin esperarlo: se navega igual si la métrica falla o tarda.
 *
 * Lo monta `ArmazonApp` solo con sesión y con la bandera prendida.
 */
import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { escucharNativo } from "@/lib/capacitor/escuchar";
import type { PluginListenerHandle } from "@/lib/capacitor/native";
import { fijarCuentaDelArmazon, pushDisponible, refrescarPush } from "@/lib/capacitor/push";
import { registrarPushAbiertoAction } from "@/lib/rhythm/actions";

import { rutaDelToque, tipoDelToque } from "../lib/push-toque";

/** Best-effort. Es `async` para que tampoco un fallo inmediato llegue a quien navega. */
async function registrarApertura(accion: unknown): Promise<void> {
  const tipo = tipoDelToque(accion);
  if (!tipo) return;
  try {
    await registrarPushAbiertoAction(tipo);
  } catch {
    // Sin evento.
  }
}

export function PushBootstrap({ userId }: { userId: string }) {
  const router = useRouter();

  useEffect(() => {
    const plugin = pushDisponible();
    if (!plugin) return;
    fijarCuentaDelArmazon(userId);
    void refrescarPush(userId);

    // addListener es asíncrono: si el componente se desmonta mientras resuelve, el handle llega
    // cuando ya no hay a quién avisar. `desmontado` lo retira igual.
    let handle: PluginListenerHandle | null = null;
    let desmontado = false;
    escucharNativo(() =>
      plugin.addListener("pushNotificationActionPerformed", (accion) => {
        void registrarApertura(accion);
        const ruta = rutaDelToque(accion);
        if (ruta) router.push(ruta);
      }),
    )
      .then((h) => {
        if (desmontado) void h.remove();
        else handle = h;
      })
      .catch(() => {});

    return () => {
      desmontado = true;
      void handle?.remove();
      fijarCuentaDelArmazon(null);
    };
  }, [userId, router]);

  return null;
}
