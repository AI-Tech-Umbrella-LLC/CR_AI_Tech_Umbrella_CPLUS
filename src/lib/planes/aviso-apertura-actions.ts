"use server";

import { getUser } from "@/lib/auth/session";
import { userToday } from "@/lib/time/user-time";
import { guardarPedidoDeApertura, yaPidioLaApertura } from "./aviso-apertura";

/** El botón «Avisame cuando abra». El usuario sale de la sesión, nunca del cliente. */
export async function pedirAvisoDeAperturaAction(): Promise<{ ok: boolean }> {
  const user = await getUser();
  if (!user) return { ok: false };
  if (await yaPidioLaApertura(user.id)) return { ok: true };
  return { ok: await guardarPedidoDeApertura(user.id, await userToday()) };
}
