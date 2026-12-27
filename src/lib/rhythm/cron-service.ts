import "server-only";

/**
 * EL RITMO DEL MES — camino SIN SESIÓN (crons). Espeja `rhythm-service.ts` con cliente
 * service-role y `userId` explícito.
 *
 * Existe porque las lecturas de sesión (`requireUser`, RLS por cookie) no tienen dónde
 * agarrarse en un cron. Es el mismo patrón que ya usa `writeDailyInsightForUserCron`
 * (insights-service.ts) y `sendWeeklyDigestForUser` (weekly-email.ts).
 *
 * ⚠ El service-role OMITE RLS. Cada query de este archivo filtra por `userId` explícito,
 * sin excepción. Un `.eq("user_id", …)` que falte acá no da error: da los datos de otra
 * persona.
 *
 * ── LA ZONA HORARIA ES EL PUNTO ─────────────────────────────────────────────
 * Vercel corre los crons en UTC. Todo el sentido de estos avisos depende de la hora
 * LOCAL del usuario: "el día 1 del mes" y "las 19:00" no significan nada en UTC para
 * alguien en Costa Rica (UTC−6). Por eso cada usuario se resuelve contra SU zona
 * (`user_settings.timezone`, con UTC de piso) antes de decidir si le toca.
 *
 * De ahí sale la estrategia del recordatorio diario: el cron corre CADA HORA y le
 * dispara solo a quien tenga las 19:00 en ese momento. 24 pasadas baratas en vez de una
 * pasada que le acierta a una sola zona.
 *
 * Ese tick horario lo dispara Vercel Cron (vercel.json, `0 * * * *`) desde que el proyecto
 * está en Vercel Pro; antes venía de .github/workflows/rhythm-daily-reminder.yml, que queda
 * para disparos manuales. Para el endpoint es indistinto: ve la misma petición con el mismo
 * CRON_SECRET.
 *
 * ── A QUIÉN NO SE LE ESCRIBE ────────────────────────────────────────────────
 * Además de las preferencias y del candado diario, hay dos reglas de contenido:
 *
 * - «Ya registró hoy»: el recordatorio diario no va a quien ya anotó algo hoy
 *   (`tocaRecordatorioDiario`).
 * - «No da señales hace N días»: ninguno de los tres avisos va a quien no abrió la app ni
 *   registró nada en `FRENO_DIARIO_DIAS` (diario) o `FRENO_MENSUAL_DIAS` (ventana y cierre)
 *   días (`avisoFrenado`, engine.ts). Vuelve solo cuando la persona regresa.
 *
 * El freno va después de los chequeos baratos y ANTES de `enviarAviso`: un aviso frenado no
 * reclama el candado, así que no escribe nada en `notification_log`. Cada corrida devuelve
 * cuántos quedaron frenados (`frenados`).
 *
 * ── POR DÓNDE SALE ──────────────────────────────────────────────────────────
 * `enviarAviso` elige el canal para los tres crons: push si la persona tiene un teléfono
 * registrado, correo si no (`elegirCanal`, engine.ts). Sin teléfono, todo es como cuando solo
 * había correo: las mismas consultas, las mismas filas y el mismo texto.
 */
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getNotificationPrefs } from "@/lib/notifications/preferences";
import { logger } from "@/lib/logger";
import { recordProductEvent } from "@/lib/product-events";
import { enviarPushAPersona } from "@/lib/push";
import { configApns, configFcm } from "@/lib/push/config";
import { personasConDispositivo } from "@/lib/push/devices";
import { hourInTz, isValidTimeZone, todayISOInTz } from "@/lib/time/user-time-core";
import { monthPeriod } from "@/modules/financial-base/engine/period";
import {
  avisoFrenado,
  diaDe,
  elegirCanal,
  enDiasDeCierre,
  estadoVentana,
  nombreMes,
  pendientesDeCierre,
  periodoDe,
  senalDeVida,
  tocaRecordatorioDiario,
  trasElPush,
  vigenciaDePush,
  FRENO_DIARIO_DIAS,
  FRENO_MENSUAL_DIAS,
  RECORDATORIO_HORA,
} from "@/lib/rhythm/engine";
import {
  avisosReclamadosHoy,
  reclamarEnvio,
  type RhythmNotificationKind,
} from "@/lib/rhythm/notification-log";
import {
  copyCierre,
  copyRegistroDiario,
  copyVentana,
  RUTA_MOVIL,
  type NudgeCopy,
  type Voz,
} from "@/lib/rhythm/nudge-copy";
import type { AuthContext } from "@/lib/auth/auth-context";

type Admin = ReturnType<typeof createServiceRoleClient>;

/** Usuario candidato con lo mínimo para decidir: su zona, su correo y cuándo se dio de alta. */
export type CronUser = {
  userId: string;
  tz: string;
  email: string | null;
  /** `created_at` de auth (instante); una de las fuentes de la señal de vida. */
  createdAt: string | null;
};

/**
 * Todos los usuarios con su zona y su correo, en DOS consultas y no en 2N.
 *
 * `auth.admin.listUsers` pagina de a 1000; se recorre entera. Con un `getUserById` por
 * usuario esto serían N llamadas a la API de auth en un cron que corre cada hora.
 */
export async function listCronUsers(admin: Admin): Promise<CronUser[]> {
  const { data: settings } = await admin.from("user_settings").select("user_id, timezone");
  const tzByUser = new Map<string, string>();
  for (const s of settings ?? []) {
    if (isValidTimeZone(s.timezone)) tzByUser.set(s.user_id, s.timezone);
  }

  const out: CronUser[] = [];
  let page = 1;
  // Tope de seguridad: 50 páginas = 50.000 usuarios. Un cron no debe poder quedarse
  // dando vueltas para siempre si la paginación se comporta raro.
  while (page <= 50) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error || !data?.users?.length) break;
    for (const u of data.users) {
      out.push({
        userId: u.id,
        // "UTC" de piso, igual que `resolveUserTz`: sin zona capturada el usuario no
        // queda excluido de los avisos, solo los recibe en horario UTC hasta que la app
        // capture su zona sola.
        tz: tzByUser.get(u.id) ?? "UTC",
        email: u.email ?? null,
        createdAt: u.created_at ?? null,
      });
    }
    if (data.users.length < 1000) break;
    page += 1;
  }
  return out;
}

/**
 * Resultado uniforme de los tres crons, solo números. `porPush` es la parte de `sent` que salió por
 * push; `frenados`, la parte de `skipped` que no recibió el aviso por inactividad.
 */
export type CronOutcome = {
  candidates: number;
  sent: number;
  porPush: number;
  skipped: number;
  frenados: number;
};

/** Lo que devuelve cada usuario: por dónde se le mandó, `"frenado"` por inactividad, o false. */
type Envio = "push" | "email" | "frenado" | false;

/**
 * Recorre usuarios y envía, best-effort. Un usuario que falla no puede dejar sin aviso a
 * los demás — es el mismo criterio de `runForUsersBestEffort`.
 *
 * `enviar` devuelve el canal si mandó algo. El orden es siempre el mismo: filtrar por datos →
 * reclamar el candado → enviar. Reclamar ANTES de enviar (ver notification-log.ts).
 */
async function recorrer(
  users: CronUser[],
  enviar: (u: CronUser, admin: Admin) => Promise<Envio>,
  admin: Admin,
): Promise<CronOutcome> {
  let sent = 0;
  let porPush = 0;
  let skipped = 0;
  let frenados = 0;
  for (const u of users) {
    try {
      const r = await enviar(u, admin);
      if (r === "push" || r === "email") {
        sent += 1;
        if (r === "push") porPush += 1;
      } else {
        skipped += 1;
        if (r === "frenado") frenados += 1;
      }
    } catch (err) {
      skipped += 1;
      logger.warn("cron de ritmo: usuario falló", {
        userId: u.userId,
        message: err instanceof Error ? err.message : "?",
      });
    }
  }
  return { candidates: users.length, sent, porPush, skipped, frenados };
}

/**
 * La señal de vida de `u` (ver `senalDeVida`, engine.ts): su último `product_events.local_day`,
 * el día de su último movimiento no automático y el de su alta, todo en SU zona. `push_enviado` no
 * cuenta: es algo que hicimos nosotros.
 *
 * Dos lecturas de UNA fila cada una (la más reciente), con `user_id` explícito: el service-role
 * omite RLS. Lanza si alguna falla, para que quien llama no envíe.
 */
async function leerSenalDeVida(admin: Admin, u: CronUser): Promise<string | null> {
  const [evento, movimiento] = await Promise.all([
    admin
      .from("product_events")
      .select("local_day")
      .eq("user_id", u.userId)
      .neq("name", "push_enviado")
      .order("local_day", { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin
      .from("transactions")
      .select("created_at")
      .eq("user_id", u.userId)
      .neq("origin", "recurring")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (evento.error) throw new Error(evento.error.message);
  if (movimiento.error) throw new Error(movimiento.error.message);

  // Un instante llevado al día de la persona, igual que `local_day` en product_events.
  const diaEnSuZona = (instante: string | null | undefined) =>
    instante ? todayISOInTz(u.tz, new Date(instante)) : null;
  return senalDeVida({
    ultimoEvento: evento.data?.local_day ?? null,
    ultimoMovimiento: diaEnSuZona(movimiento.data?.created_at),
    alta: diaEnSuZona(u.createdAt),
  });
}

/**
 * ¿El aviso queda frenado por inactividad? Si la señal de vida no se puede leer, SÍ: ante la
 * duda, callar (mismo criterio que `reclamarEnvio`). El log no lleva ids.
 */
async function frenadoPorInactividad(
  admin: Admin,
  u: CronUser,
  hoy: string,
  topeDias: number,
): Promise<boolean> {
  try {
    return avisoFrenado({ hoy, senalDeVida: await leerSenalDeVida(admin, u), topeDias });
  } catch (err) {
    logger.warn("cron de ritmo: no se pudo leer la señal de vida", {
      message: err instanceof Error ? err.message : "?",
    });
    return true;
  }
}

/** household_id activo, para etiquetar la fila de notification_log. */
async function householdOf(admin: Admin, userId: string): Promise<string | null> {
  const { getActiveHouseholdId } = await import("@/lib/household/active");
  return getActiveHouseholdId(admin, userId);
}

// ── Envoltorio de correo ────────────────────────────────────────────────────

/**
 * Correo del ritmo: mismo marco visual para los tres, con enlace de baja funcional.
 *
 * Si falta `UNSUBSCRIBE_SECRET` o la URL base NO se manda — misma salvaguarda que
 * `weekly-email.ts`. Un correo automático sin baja que funcione es spam, por buena que
 * sea la intención.
 */
async function enviarCorreoRitmo(args: {
  userId: string;
  to: string;
  subject: string;
  titulo: string;
  cuerpo: string;
  ctaLabel: string;
  ctaPath: string;
}): Promise<boolean> {
  const { getServerEnv } = await import("@/lib/env");
  const { sendEmail, isEmailConfigured } = await import("@/lib/email/send");
  const { signUnsubscribeToken } = await import("@/lib/notifications/unsubscribe-token");
  const { listUnsubscribeHeaders } = await import("@/lib/email/list-unsubscribe");
  const { escapeHtml } = await import("@/lib/security/escape-html");

  if (!isEmailConfigured()) return false;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  const secret = getServerEnv().UNSUBSCRIBE_SECRET;
  if (!baseUrl || !secret) return false;

  const token = signUnsubscribeToken(args.userId, "email", secret);
  const unsubUrl = `${baseUrl}/api/notifications/unsubscribe?token=${token}`;
  const ctaUrl = `${baseUrl}${args.ctaPath}`;

  const html =
    `<div style="font-family:system-ui,Arial,sans-serif;max-width:520px">` +
    `<h2 style="font-size:18px;margin:0 0 10px;color:#111827">${escapeHtml(args.titulo)}</h2>` +
    `<p style="font-size:14px;line-height:1.6;color:#374151;margin:0 0 18px">${escapeHtml(args.cuerpo)}</p>` +
    `<p style="margin:0 0 20px"><a href="${ctaUrl}" ` +
    `style="display:inline-block;padding:10px 18px;border-radius:8px;background:#1f2937;` +
    `color:#fff;text-decoration:none;font-size:14px">${escapeHtml(args.ctaLabel)}</a></p>` +
    `<hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0 12px" />` +
    `<p style="font-size:12px;color:#9ca3af">Recibís este correo porque tenés activos los ` +
    `recordatorios del mes. <a href="${unsubUrl}" style="color:#6b7280">Darme de baja</a>.</p>` +
    `</div>`;

  const res = await sendEmail({
    to: args.to,
    subject: args.subject,
    html,
    headers: listUnsubscribeHeaders(unsubUrl),
  });
  return res.ok;
}

// ── Elegir canal y enviar (común a los tres) ────────────────────────────────

/** Si se puede mandar push en esta corrida, y a quiénes. */
type CanalPush = { pushListo: boolean; personas: ReadonlySet<string> };

async function leerCanalPush(): Promise<CanalPush> {
  const pushListo = configFcm() !== null || configApns() !== null;
  if (!pushListo) return { pushListo, personas: new Set() };
  try {
    return { pushListo, personas: await personasConDispositivo() };
  } catch (err) {
    // Un problema del push no puede dejar a nadie sin su correo.
    logger.warn("cron de ritmo: no se pudo leer quién tiene push", {
      message: err instanceof Error ? err.message : "?",
    });
    return { pushListo, personas: new Set() };
  }
}

/** UNA lectura por corrida, y recién cuando la primera persona llega a la etapa de envío. */
function canalPushDeLaCorrida(): () => Promise<CanalPush> {
  let lectura: Promise<CanalPush> | undefined;
  return () => (lectura ??= leerCanalPush());
}

/** Lo que cambia entre un cron y otro a la hora de enviar. */
export type AvisoDelRitmo = {
  kind: RhythmNotificationKind;
  /** El día de la persona, en SU zona. */
  hoy: string;
  /** Adónde lleva el botón del correo. El push usa `RUTA_MOVIL`. */
  rutaWeb: string;
  /**
   * Corre con el canal ya elegido y antes de reclamar el candado: `null` si no hay nada que decir.
   * Lo que devuelve arma el texto y corre después de reclamar, una vez por canal intentado.
   */
  preparar: () => Promise<((voz: Voz) => Promise<NudgeCopy>) | null>;
};

/**
 * Manda UN aviso a UNA persona por el canal que le toca. Es la cola de los tres crons: las reglas
 * viven en engine.ts (`elegirCanal`, `trasElPush`) y acá solo se aplican.
 *
 * Las preferencias se leen una sola vez y sirven para los dos canales. En los dos, el candado se
 * reclama ANTES de enviar. Los dos hablan de «vos».
 */
export async function enviarAviso(
  u: CronUser,
  admin: Admin,
  canalPush: () => Promise<CanalPush>,
  aviso: AvisoDelRitmo,
): Promise<Envio> {
  const { kind, hoy } = aviso;
  const { pushListo, personas } = await canalPush();
  const tieneDispositivo = personas.has(u.userId);
  if (!tieneDispositivo && !u.email) return false;

  const ctx: AuthContext = { db: admin, userId: u.userId };
  const prefs = await getNotificationPrefs(u.userId, ctx);

  const pushDeHoy =
    pushListo && tieneDispositivo
      ? await avisosReclamadosHoy({ channel: "push", sentOn: hoy, ctx })
      : [];
  // ESTE aviso ya se atendió hoy por push: es el cron corriendo otra vez. Es el mismo «nada» de
  // `trasElPush`; sin esto, `elegirCanal` lo mandaría de nuevo por correo.
  if (pushDeHoy.includes(kind)) return false;

  const horaLocal = hourInTz(u.tz);
  const canal = elegirCanal({
    pushListo,
    tieneDispositivo,
    prefPush: prefs.push,
    yaHuboPushHoy: pushDeHoy.length > 0,
    horaLocal,
    prefEmail: prefs.email,
    tieneCorreo: Boolean(u.email),
  });
  if (!canal) return false;

  const redactar = await aviso.preparar();
  if (!redactar) return false;

  if (canal === "push") {
    const reclamado = await reclamarEnvio({ kind, channel: "push", sentOn: hoy, ctx });
    let entregados = 0;
    if (reclamado) {
      const copy = await redactar("vos");
      const resumen = await enviarPushAPersona(u.userId, {
        tipo: kind,
        titulo: copy.titulo,
        cuerpo: copy.cuerpo,
        ruta: RUTA_MOVIL[kind],
        venceEnSegundos: vigenciaDePush(horaLocal) ?? 0,
      });
      entregados = resumen.entregados;
    }
    const sigue = trasElPush({ reclamado, entregados });
    if (sigue === "nada") return false;
    if (sigue === "listo") {
      // Best-effort: no lanza ni cambia lo que ya se envió.
      await recordProductEvent(u.userId, hoy, { kind: "push_enviado", aviso: kind });
      return "push";
    }
  }

  // Se llega con el canal en correo, o porque ningún teléfono recibió el push.
  if (!u.email || !prefs.email) return false;
  // 23505 → alguien ya reclamó hoy → no mandar.
  if (!(await reclamarEnvio({ kind, channel: "email", sentOn: hoy, ctx }))) return false;

  const copy = await redactar("vos");
  const enviado = await enviarCorreoRitmo({
    userId: u.userId,
    to: u.email,
    subject: copy.titulo,
    titulo: copy.titulo,
    cuerpo: copy.cuerpo,
    ctaLabel: copy.cta,
    ctaPath: aviso.rutaWeb,
  });
  return enviado ? "email" : false;
}

// ── 1. Ventana de configuración (días 1-5) ──────────────────────────────────

/** Cron diario: "Ajustá tus sobres de {mes}" mientras la ventana esté abierta. */
export async function runVentanaCron(): Promise<CronOutcome> {
  const admin = createServiceRoleClient();
  const users = await listCronUsers(admin);
  const canalPush = canalPushDeLaCorrida();

  return recorrer(
    users,
    async (u) => {
      const hoy = todayISOInTz(u.tz);
      const { year, month } = periodoDe(hoy);
      const period = monthPeriod(year, month);

      // Agenda de cobros (puerta 2 de 2 — la otra es el page load). Va ACÁ ARRIBA,
      // antes de las compuertas de envío: no depende de que la ventana esté abierta
      // ni de que se pueda mandar el correo. Si la única puerta fuera la pantalla,
      // quien no abre la Base —pero le habla al chat o recibe notificaciones—
      // seguiría con el mes a medias, y de ese presupuesto salen los indicadores.
      // Misma función que el page load, con service-role inyectado. Best-effort:
      // que falle no debe tumbar el recordatorio de este usuario ni el del resto.
      try {
        const { ensureRecurringIncome } =
          await import("@/modules/financial-base/services/budget-service");
        await ensureRecurringIncome(period, { db: admin, userId: u.userId });
      } catch {
        // sigue con el nudge igual.
      }

      // ¿La ventana sigue abierta para su hogar?
      const householdId = await householdOf(admin, u.userId);
      let q = admin
        .from("budget_month_config")
        .select("closed_at")
        .eq("period_year", year)
        .eq("period_month", month);
      q = householdId
        ? q.eq("household_id", householdId)
        : q.eq("user_id", u.userId).is("household_id", null);
      const { data: config } = await q.maybeSingle();

      const ventana = estadoVentana({ dia: diaDe(hoy), closedAt: config?.closed_at ?? null });
      if (!ventana.abierta) return false;
      if (await frenadoPorInactividad(admin, u, hoy, FRENO_MENSUAL_DIAS)) return "frenado";

      return enviarAviso(u, admin, canalPush, {
        kind: "ventana_presupuesto",
        hoy,
        rutaWeb: "/gastos",
        preparar: async () => async (voz) => {
          // Cuántos sobres ya tienen monto: cambia el tono del mensaje. Consulta de conteo,
          // no los totales convertidos — acá no hace falta la cifra, solo si hay o no.
          const { count } = await admin
            .from("budget_items")
            .select("id", { count: "exact", head: true })
            .eq("user_id", u.userId)
            .eq("type", "expense")
            .eq("period_year", period.year)
            .eq("period_month", period.month)
            .gt("amount", 0);
          return copyVentana({
            voz,
            mes: nombreMes(month),
            diasRestantes: ventana.diasRestantes,
            sobresConPresupuesto: count ?? 0,
          });
        },
      });
    },
    admin,
  );
}

// ── 2. Cierre de mes (día 28 → último) ──────────────────────────────────────

/** Cron diario: "Cerrá {mes} con todo registrado", con lo que falta. */
export async function runCierreCron(): Promise<CronOutcome> {
  const admin = createServiceRoleClient();
  const users = await listCronUsers(admin);
  const canalPush = canalPushDeLaCorrida();

  return recorrer(
    users,
    async (u) => {
      const hoy = todayISOInTz(u.tz);
      const { year, month } = periodoDe(hoy);
      if (!enDiasDeCierre({ dia: diaDe(hoy), year, month })) return false;
      if (await frenadoPorInactividad(admin, u, hoy, FRENO_MENSUAL_DIAS)) return "frenado";

      return enviarAviso(u, admin, canalPush, {
        kind: "cierre_mes",
        hoy,
        rutaWeb: "/transacciones",
        preparar: async () => {
          const conteos = await conteosCierreCron(admin, u.userId, monthPeriod(year, month));
          const pendientes = pendientesDeCierre(conteos).map((p) => p.texto);
          // Sin pendientes no se escribe. Un aviso que dice "todo en orden" entrena a
          // ignorar los avisos.
          if (pendientes.length === 0) return null;
          return async (voz) => copyCierre({ voz, mes: nombreMes(month), pendientes });
        },
      });
    },
    admin,
  );
}

/**
 * Los cuatro conteos del cierre, con service-role y `userId` explícito.
 *
 * Versión deliberadamente más simple que `getConteosCierre` de la sesión: consulta las
 * tablas crudas en vez de pasar por los servicios (que normalizan moneda, resuelven el
 * hogar y arman etiquetas). Para decidir "¿le escribo?" alcanza con contar, y esto corre
 * una vez por usuario en un cron diario.
 *
 * La contrapartida es real y hay que nombrarla: acá NO se incluyen las filas del resto
 * del hogar, solo las propias. El correo es personal —le llega a cada miembro— así que
 * cuenta lo suyo. La pantalla, que es del hogar, usa la otra versión.
 */
async function conteosCierreCron(
  admin: Admin,
  userId: string,
  period: { year: number; month: number; from: string; to: string },
): Promise<{
  metasSinAporte: number;
  deudasSinPago: number;
  sobresSinMovimiento: number;
  transaccionesSinSobre: number;
}> {
  const [{ data: txns }, { data: goals }, { data: debts }, { data: budget }] = await Promise.all([
    admin
      .from("transactions")
      .select("kind, category_id, linked_kind, linked_id")
      .eq("user_id", userId)
      .gte("occurred_on", period.from)
      .lte("occurred_on", period.to),
    admin
      .from("savings_goals")
      .select("id, monthly_contribution")
      .eq("user_id", userId)
      .gt("monthly_contribution", 0),
    admin
      .from("debts")
      .select("id, current_payment")
      .eq("user_id", userId)
      .gt("current_payment", 0),
    admin
      .from("budget_items")
      .select("category_id, amount")
      .eq("user_id", userId)
      .eq("type", "expense")
      .eq("period_year", period.year)
      .eq("period_month", period.month)
      .gt("amount", 0),
  ]);

  // El saldo guardado es el de antes de los pagos: una deuda ya pagada no «falta».
  const { idsDeDeudasSaldadas } = await import("@/modules/control/services/debts-service");
  const saldadas = debts?.length ? await idsDeDeudasSaldadas({ db: admin, userId }) : new Set();

  const filas = txns ?? [];
  const conAporte = new Set(
    filas.filter((t) => t.linked_kind === "goal" && t.linked_id).map((t) => t.linked_id),
  );
  const conPago = new Set(
    filas.filter((t) => t.linked_kind === "debt" && t.linked_id).map((t) => t.linked_id),
  );
  const categoriasConGasto = new Set(
    filas.filter((t) => t.kind === "gasto" && t.category_id).map((t) => t.category_id),
  );

  return {
    metasSinAporte: (goals ?? []).filter((g) => !conAporte.has(g.id)).length,
    deudasSinPago: (debts ?? []).filter((d) => !conPago.has(d.id) && !saldadas.has(d.id)).length,
    transaccionesSinSobre: filas.filter((t) => t.kind === "gasto" && !t.category_id).length,
    sobresSinMovimiento: (budget ?? []).filter(
      (b) => b.category_id && !categoriasConGasto.has(b.category_id),
    ).length,
  };
}

// ── 3. Recordatorio diario (19:00 en la zona de cada quien) ─────────────────

/**
 * Cron HORARIO: le escribe solo a quien tenga las 19:00 ahora mismo en su zona.
 *
 * Correr cada hora y filtrar por zona es lo que hace que "las 19:00" signifique las 19:00
 * de la persona y no las de Vercel. El costo de las 23 pasadas que no le tocan a nadie es
 * un par de consultas; la alternativa —un cron por zona horaria— no existe.
 */
export async function runRecordatorioDiarioCron(): Promise<CronOutcome> {
  const admin = createServiceRoleClient();
  const users = await listCronUsers(admin);
  const canalPush = canalPushDeLaCorrida();

  return recorrer(
    users,
    async (u) => {
      const hora = hourInTz(u.tz);
      // Chequeo baratísimo primero: descarta ~23/24 de los usuarios sin tocar la base.
      if (hora !== RECORDATORIO_HORA) return false;

      const hoy = todayISOInTz(u.tz);
      const { count } = await admin
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", u.userId)
        .eq("occurred_on", hoy);

      // La decisión vive en el engine puro (y está testeada ahí), no acá.
      if (
        !tocaRecordatorioDiario({
          horaLocal: hora,
          movimientosHoy: count ?? 0,
          yaNotificadoHoy: false, // el candado real es `reclamarEnvio`, en `enviarAviso`
        })
      ) {
        return false;
      }
      // Solo llega acá quien tiene las 19:00 y no registró nada hoy: las lecturas de la señal
      // de vida no corren para el resto.
      if (await frenadoPorInactividad(admin, u, hoy, FRENO_DIARIO_DIAS)) return "frenado";

      return enviarAviso(u, admin, canalPush, {
        kind: "registro_diario",
        hoy,
        rutaWeb: "/transacciones",
        preparar: async () => async (voz) => copyRegistroDiario(voz),
      });
    },
    admin,
  );
}
