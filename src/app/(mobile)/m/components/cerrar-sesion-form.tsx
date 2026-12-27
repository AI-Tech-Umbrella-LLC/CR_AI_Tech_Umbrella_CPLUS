"use client";

import type { CSSProperties, ReactNode } from "react";
import { signOutAction } from "@/lib/auth/actions";
import { cerrarSesionCompras } from "@/lib/capacitor/purchases";
import { desactivarPush } from "@/lib/capacitor/push";

/**
 * El form de «Cerrar sesión» del móvil. Antes de la Server Action olvida este teléfono para los
 * avisos push —mientras todavía hay sesión, que es lo que pide el servidor; nunca demora más de
 * 3 s— y desvincula la cuenta de RevenueCat, para que quien entre después en el mismo teléfono no
 * herede los avisos ni las compras de ésta. En el navegador las dos son no-op y el form se
 * comporta igual que antes.
 * El botón lo pone la pantalla: este componente solo es el form.
 */
export function CerrarSesionForm({
  style,
  children,
}: {
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <form
      style={style}
      action={async () => {
        // Los avisos push de esta cuenta se olvidan mientras todavía hay sesión (tope de 3 s).
        await desactivarPush();
        await cerrarSesionCompras();
        // `salida`: la entrada borra de este teléfono los pagos por notificación (solo app de Android).
        await signOutAction("/m/login?salida=1");
      }}
    >
      {children}
    </form>
  );
}
