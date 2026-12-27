import "server-only";

import { after } from "next/server";
import type { User } from "@supabase/supabase-js";

import { readEffectivePlan } from "@/lib/auth/effective-plan";
import { isEmailConfigured, sendEmail } from "@/lib/email/send";
import { listUnsubscribeHeaders } from "@/lib/email/list-unsubscribe";
import { getClientEnv, getServerEnv } from "@/lib/env";
import { tiersV2Enabled } from "@/lib/flags";
import { logger } from "@/lib/logger";
import { getNotificationPrefs } from "@/lib/notifications/preferences";
import { signUnsubscribeToken } from "@/lib/notifications/unsubscribe-token";
import { TRIAL_DAYS } from "@/lib/plan";
import { escapeHtml } from "@/lib/security/escape-html";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

/**
 * El correo a quien se registra con un código: su descuento lo espera en la web. Va por correo
 * porque la app no puede decirlo (Apple 3.1.1 prohíbe llevar a pagar afuera desde adentro).
 *
 * Sale una sola vez, apenas nace la fila de `referrals`, que es única por persona. Quien ya tenía
 * cuenta y puso un código después no lo recibe: el texto dice «creaste tu cuenta con el código».
 */
const RECIEN_REGISTRADO_MS = 60 * 60 * 1000;

/** Cuerpo del correo. Exportado para probarlo sin mandar nada. */
export function htmlCodigoReferido(input: {
  nombre: string | null;
  urlPlanes: string;
  urlBaja: string;
}): { subject: string; html: string } {
  const saludo = input.nombre ? `Hola, ${escapeHtml(input.nombre)}:` : "Hola:";
  const p = (texto: string) => `<p style="margin:0 0 14px">${texto}</p>`;
  const html =
    `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto;padding:28px 24px;color:#1d1d1f;line-height:1.55">` +
    `<p style="margin:0 0 22px;font-weight:700;font-size:16px;letter-spacing:-0.02em">CARTERA<span style="color:#378451">+</span></p>` +
    p(saludo) +
    p("Creaste tu cuenta con el código de alguien que ya usa CARTERA+.") +
    p(
      `Si te suscribís desde nuestra web, pagás <strong>10 % menos</strong>, también en cada renovación. ` +
        `Tenés <strong>${TRIAL_DAYS} días gratis</strong>: hoy no pagás nada y podés cancelar antes del primer cobro.`,
    ) +
    `<p style="margin:22px 0"><a href="${escapeHtml(input.urlPlanes)}" style="display:inline-block;background:#378451;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600">Ver los planes con mi descuento</a></p>` +
    p("El descuento vale solo en la web. Entrá con este mismo correo para que se aplique.") +
    p("Si ya elegiste tu plan, no tenés que hacer nada más.") +
    p("El equipo de CARTERA+") +
    `<p style="margin:26px 0 0;color:#8e8e93;font-size:12px">¿No querés recibir más correos como este? ` +
    `<a href="${escapeHtml(input.urlBaja)}" style="color:#8e8e93">Date de baja acá</a>.</p>` +
    `</div>`;
  return { subject: "Tu código ya está listo: 10 % menos en CARTERA+", html };
}

/** El primer nombre, si la cuenta lo trae (Google lo trae; el alta con correo, no). */
function primerNombre(user: User): string | null {
  const m = user.user_metadata as Record<string, unknown> | undefined;
  const completo = m?.full_name ?? m?.name;
  return typeof completo === "string" ? (completo.trim().split(/\s+/)[0] ?? "") || null : null;
}

/** Manda el correo si corresponde. Devuelve por qué no, para el log. Nunca lanza. */
export async function enviarCodigoReferido(
  user: User,
  ahora: number = Date.now(),
): Promise<{ enviado: boolean; motivo?: string }> {
  try {
    // Sin los planes nuevos el código no descuenta nada: prometerlo sería mentir.
    if (!tiersV2Enabled()) return { enviado: false, motivo: "planes nuevos cerrados" };
    if (!user.email) return { enviado: false, motivo: "sin correo" };
    if (ahora - Date.parse(user.created_at) > RECIEN_REGISTRADO_MS) {
      return { enviado: false, motivo: "cuenta anterior" };
    }
    const secret = getServerEnv().UNSUBSCRIBE_SECRET;
    const base = getClientEnv().NEXT_PUBLIC_APP_URL;
    // Sin baja funcional no se manda, igual que el resumen semanal.
    if (!isEmailConfigured() || !secret) return { enviado: false, motivo: "correo no configurado" };

    const db = createServiceRoleClient();
    if ((await readEffectivePlan(db, user.id)) !== "ninguno")
      return { enviado: false, motivo: "ya tiene plan" };
    const prefs = await getNotificationPrefs(user.id, { db, userId: user.id });
    if (!prefs.email) return { enviado: false, motivo: "correos apagados" };

    const token = signUnsubscribeToken(user.id, "email", secret);
    const urlBaja = `${base}/api/notifications/unsubscribe?token=${token}`;
    const { subject, html } = htmlCodigoReferido({
      nombre: primerNombre(user),
      urlPlanes: `${base}/empezar?reanudar=1`,
      urlBaja,
    });
    const r = await sendEmail({
      to: user.email,
      subject,
      html,
      headers: listUnsubscribeHeaders(urlBaja),
    });
    if (r.ok) return { enviado: true };
    return { enviado: false, motivo: r.error ?? "omitido" };
  } catch (err) {
    return { enviado: false, motivo: err instanceof Error ? err.message : "?" };
  }
}

/** Lo deja para después de responder: el alta no espera al servidor de correo. */
export function programarCorreoCodigo(user: User): void {
  try {
    after(async () => {
      const r = await enviarCodigoReferido(user);
      logger.info("correo de código de referido", r);
    });
  } catch {
    // Fuera de una petición no hay `after()`: sin correo. Nunca tumba el alta.
  }
}
