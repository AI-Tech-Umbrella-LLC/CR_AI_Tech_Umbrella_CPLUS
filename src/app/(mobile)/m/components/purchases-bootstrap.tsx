"use client";

import { useEffect } from "react";
import { capacitorAvisosAndroid, isCapacitor } from "@/lib/capacitor/native";
import { configurarCompras } from "@/lib/capacitor/purchases";

/**
 * Configura RevenueCat con el UUID de la cuenta al abrir la app (solo app nativa; no-op en
 * web). Es lo que permite que el webhook sepa de quién es cada compra. No pinta nada.
 *
 * En el mismo arranque, el shell de Android revisa los pagos por notificación: si los encendió otra
 * cuenta, o su bandera se apagó, los borra del teléfono. Va acá porque es lo mismo (al abrir, con la
 * cuenta en la mano) y así no suma peso a todas las pantallas.
 */
export function PurchasesBootstrap({
  userId,
  avisosAndroid,
}: {
  userId: string;
  /** La bandera de los pagos por notificación, leída en el servidor. */
  avisosAndroid: boolean;
}) {
  useEffect(() => {
    if (isCapacitor()) void configurarCompras(userId);
    void capacitorAvisosAndroid()?.cuidar({ cuenta: userId, vigente: avisosAndroid });
  }, [userId, avisosAndroid]);
  return null;
}
