"use client";

import { useEffect, useState, type ReactNode } from "react";

import { capacitorAvisosAndroid } from "@/lib/capacitor/native";

/** Pinta lo que lleva adentro solo en la app de Android que sabe leer pagos de las notificaciones. */
export function SoloConAvisosAndroid({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => setVisible(capacitorAvisosAndroid() !== null), []);
  return visible ? children : null;
}
