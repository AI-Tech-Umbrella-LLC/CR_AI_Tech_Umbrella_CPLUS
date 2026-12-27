"use client";

import dynamic from "next/dynamic";

/**
 * La invitación a los avisos push, en su propio archivo. Va desde un componente cliente a propósito:
 * pedida así desde `ArmazonApp`, que es de servidor, Next la suma al arranque de todas las pantallas
 * de `/m` aunque la bandera esté apagada y no se monte.
 */
export const InvitacionPushDiferida = dynamic(
  () => import("./invitacion-push").then((m) => m.InvitacionPush),
  { ssr: false },
);
