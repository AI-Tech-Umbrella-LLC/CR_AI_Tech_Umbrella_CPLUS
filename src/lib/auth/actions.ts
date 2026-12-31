"use server";

/**
 * Server Actions de autenticación. Pensadas para useActionState:
 * (prevState, formData) => ActionState.
 *
 * Principios de seguridad:
 * - Errores genéricos en español; nunca se filtran detalles internos.
 * - El reset de contraseña NO revela si un correo existe.
 */
import { redirect, RedirectType } from "next/navigation";
import { headers } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  signInSchema,
  signUpSchema,
  empezarSchema,
  requestResetSchema,
  updatePasswordSchema,
} from "@/lib/auth/schemas";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { rateLimit, RATE_LIMITS, clientIpFromHeaders } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { safeInternalPath } from "@/lib/security/safe-redirect";
import { completarAlta } from "@/lib/auth/completar-alta";
import { leerEnlaceCorreo } from "@/lib/auth/enlace-correo";
import { registrarAceptacionConServicio } from "@/lib/legal/aceptacion";
import { tiersV2Enabled, webV2Enabled } from "@/lib/flags";
import { esPlanEnVenta } from "@/lib/plan";
import { planDestacado } from "@/lib/planes/vitrina";

/** Mensaje genérico cuando se excede el rate limit (no revela detalles). */
const TOO_MANY = "Demasiados intentos. Esperá un momento e intentá de nuevo.";

/**
 * GoTrue devuelve `weak_password` cuando la contraseña es débil o aparece en filtraciones
 * públicas ("Prevent use of leaked passwords"). Depende solo de la contraseña, así que
 * decirlo no revela si el correo existe.
 */
const CONTRASENA_FILTRADA =
  "Por seguridad, hace falta otra contraseña: esa aparece en filtraciones públicas o es muy fácil de adivinar.";

export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  /**
   * Lo que la persona había escrito, para volver a mostrarlo tras un error.
   * React 19 reinicia el <form> cuando termina la acción, así que sin esto un
   * error en la contraseña borraba también el correo y el plan elegido.
   */
  values?: Record<string, string>;
  /**
   * Por qué falló, cuando la pantalla tiene que ofrecer algo distinto del mensaje. `sin_sesion`:
   * el enlace del correo ya no abre sesión, y el formulario ofrece «Pedir otro enlace».
   */
  motivo?: "sin_sesion";
};

function zodToFieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const key = String(i.path[0] ?? "form");
    if (!out[key]) out[key] = i.message;
  }
  return out;
}

function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

export async function signInAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { ok: false, fieldErrors: zodToFieldErrors(parsed.error.issues) };
  }

  // Anti fuerza bruta: limita por IP (spray) y por correo (ataque dirigido).
  const ip = clientIpFromHeaders(await headers());
  const email = parsed.data.email.toLowerCase();
  const [ipRl, emailRl] = await Promise.all([
    rateLimit(`auth:ip:${ip}`, RATE_LIMITS.auth),
    rateLimit(`auth:email:${email}`, RATE_LIMITS.auth),
  ]);
  if (!ipRl.ok || !emailRl.ok) {
    return { ok: false, message: TOO_MANY };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    logger.warn("signIn fallido", { code: error.code });
    // La ayuda es la misma para cualquier correo y cualquier error: no dice con qué entra la cuenta
    // ni si existe.
    return {
      ok: false,
      message:
        "Correo o contraseña incorrectos. Si creaste tu cuenta con Google, tocá «Continuar con Google».",
    };
  }

  // `replace`, no push (el default de `redirect` en una server action): con push, Atrás desde
  // la app vuelve al formulario de entrada con la sesión ya abierta.
  redirect(safeInternalPath(formData.get("next"), "/dashboard"), RedirectType.replace);
}

export async function signUpAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = signUpSchema.safeParse({
    displayName: formData.get("displayName"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirm: formData.get("confirm"),
    acepta_terminos: formData.get("acepta_terminos"),
  });
  if (!parsed.success) {
    // `values` devuelve lo re-sembrable: React 19 resetea el formulario al terminar la
    // acción, y sin esto la casilla vuelve vacía y hay que volver a marcarla.
    return {
      ok: false,
      fieldErrors: zodToFieldErrors(parsed.error.issues),
      values: {
        displayName: String(formData.get("displayName") ?? ""),
        email: String(formData.get("email") ?? ""),
        acepta_terminos: String(formData.get("acepta_terminos") ?? ""),
      },
    };
  }

  // Anti abuso: evita creación masiva de cuentas / bombardeo de correos por IP.
  const ip = clientIpFromHeaders(await headers());
  const signupRl = await rateLimit(`signup:ip:${ip}`, RATE_LIMITS.auth);
  if (!signupRl.ok) {
    return { ok: false, message: TOO_MANY };
  }

  // Tras confirmar el correo, vuelve a `next` (p. ej. aceptar invitación) o al
  // onboarding. El valor va anidado, así que se codifica para el callback.
  const next = safeInternalPath(formData.get("next"), "/bienvenida");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${appUrl()}/auth/callback?next=${encodeURIComponent(next)}`,
      data: { display_name: parsed.data.displayName },
    },
  });
  // La aceptación se registra ACÁ, no al confirmar el correo: el consentimiento se dio
  // en este momento, con el texto publicado ahora. Todavía no hay sesión —falta confirmar
  // el correo— así que la escribe el service-role.
  if (!error && data.user) await registrarAceptacionConServicio(data.user.id);
  if (error) {
    logger.warn("signUp fallido", { code: error.code });
    if (error.code === "weak_password") {
      // `values`: React 19 resetea el formulario al terminar la acción; así no se pierde
      // el nombre, el correo ni la casilla. Nunca la contraseña.
      return {
        ok: false,
        message: CONTRASENA_FILTRADA,
        values: {
          displayName: parsed.data.displayName,
          email: parsed.data.email,
          acepta_terminos: String(formData.get("acepta_terminos") ?? ""),
        },
      };
    }
    // Mensaje genérico para no revelar si el correo ya existe.
    return {
      ok: true,
      message: "Si el correo es válido, te enviamos un enlace de confirmación. Revisa tu bandeja.",
    };
  }

  return {
    ok: true,
    message: "Te enviamos un enlace de confirmación. Revisa tu correo para continuar.",
  };
}

export async function requestPasswordResetAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = requestResetSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { ok: false, fieldErrors: zodToFieldErrors(parsed.error.issues) };
  }

  // Anti bombardeo de correos de reset: limita por IP y por correo. Si se
  // excede, se devuelve la MISMA respuesta genérica (no revela nada por volumen).
  const ip = clientIpFromHeaders(await headers());
  const email = parsed.data.email.toLowerCase();
  const [ipRl, emailRl] = await Promise.all([
    rateLimit(`reset:ip:${ip}`, RATE_LIMITS.passwordReset),
    rateLimit(`reset:email:${email}`, RATE_LIMITS.passwordReset),
  ]);
  if (!ipRl.ok || !emailRl.ok) {
    return {
      ok: true,
      message:
        "Si existe una cuenta con ese correo, te enviamos un enlace para restablecer tu contraseña.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${appUrl()}/auth/callback?next=/reset-password/nueva`,
  });
  // Se registra para poder ver si el correo no sale (límite de envíos, SMTP…), sin el correo de
  // la persona. La respuesta no cambia: decir que falló revelaría si la cuenta existe.
  if (error) {
    logger.error("resetPasswordForEmail fallido", { code: error.code, status: error.status });
  }

  // Respuesta idéntica exista o no la cuenta.
  return {
    ok: true,
    message:
      "Si existe una cuenta con ese correo, te enviamos un enlace para restablecer tu contraseña.",
  };
}

/**
 * Canjea el enlace del correo (`/auth/confirm`) por una sesión. Es un POST a propósito: abrir la
 * página no gasta el enlace, solo lo gasta tocar «Continuar».
 */
export async function confirmarEnlaceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const enlace = leerEnlaceCorreo({
    type: formData.get("type"),
    tokenHash: formData.get("token_hash"),
    next: formData.get("next"),
  });
  // Sin parámetros, la página muestra «Este enlace no es válido».
  if (!enlace) redirect("/auth/confirm", RedirectType.replace);

  const ip = clientIpFromHeaders(await headers());
  const rl = await rateLimit(`auth-confirm:ip:${ip}`, RATE_LIMITS.auth);
  if (!rl.ok) {
    return { ok: false, message: "Demasiados intentos. Esperá un momento e intentá de nuevo." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({
    type: enlace.type,
    token_hash: enlace.tokenHash,
  });
  if (error) {
    logger.warn("verifyOtp fallido", { code: error.code, status: error.status });
    // Límite de Supabase, caída o red: el enlace puede seguir vivo, así que no se da por vencido.
    const status = error.status ?? 0;
    if (status === 429 || status < 400 || status >= 500) {
      return {
        ok: false,
        message: "No pudimos verificar el enlace. Esperá un momento e intentá de nuevo.",
      };
    }
    redirect(
      enlace.type === "signup"
        ? "/auth/confirm?error=vencido&type=signup"
        : "/auth/confirm?error=vencido",
      RedirectType.replace,
    );
  }

  if (enlace.type === "signup") await completarAlta(supabase);

  // `replace`: Atrás no debe volver a un enlace ya gastado.
  redirect(enlace.next, RedirectType.replace);
}

/** Sin sesión: el cliente no la encontró (AuthSessionMissingError) o GoTrue no la reconoce. */
function sinSesion(error: { code?: string; name?: string }): boolean {
  return (
    error.name === "AuthSessionMissingError" ||
    error.code === "session_not_found" ||
    error.code === "session_expired"
  );
}

export async function updatePasswordAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = updatePasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) {
    return { ok: false, fieldErrors: zodToFieldErrors(parsed.error.issues) };
  }

  // Limita reintentos del cambio de contraseña por IP.
  const ip = clientIpFromHeaders(await headers());
  const pwdRl = await rateLimit(`pwd-update:ip:${ip}`, RATE_LIMITS.auth);
  if (!pwdRl.ok) {
    return { ok: false, message: TOO_MANY };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    logger.warn("updatePassword fallido", { code: error.code });
    if (error.code === "weak_password") return { ok: false, message: CONTRASENA_FILTRADA };
    if (error.code === "same_password") {
      return { ok: false, message: "Esa ya es tu contraseña. Elegí una distinta." };
    }
    // «El enlace pudo expirar» solo cuando falta la sesión que abrió el enlace; antes era la
    // respuesta de cualquier error y confundía (p. ej. al repetir la contraseña de siempre).
    if (sinSesion(error)) {
      // Desde Cuenta no hay enlace de por medio: lo que venció es la sesión de siempre.
      if (formData.get("origen") === "cuenta") {
        return { ok: false, message: "Tu sesión venció. Volvé a entrar." };
      }
      return {
        ok: false,
        motivo: "sin_sesion",
        message: "No pudimos actualizar la contraseña. El enlace pudo expirar.",
      };
    }
    return { ok: false, message: "No pudimos actualizar la contraseña. Intentá de nuevo." };
  }

  // `next` (interno) permite que el móvil regrese a /m/perfil en vez de saltar a la web. Sin
  // `next` (flujo web de reset), la casa: con la web nueva es /m, porque /dashboard llevaba a una
  // cuenta sin plan a /empezar y de ahí a la portada. `replace`: Atrás no debe volver al
  // formulario de la contraseña nueva.
  redirect(
    safeInternalPath(formData.get("next"), webV2Enabled() ? "/m" : "/dashboard"),
    RedirectType.replace,
  );
}

export async function signInWithGoogleAction(formData?: FormData): Promise<void> {
  // `next` viaja en un campo oculto del <form>: así el botón de Google de /empezar
  // vuelve a /empezar/pagar con el plan, y no al panel. Solo rutas internas.
  const next = safeInternalPath(formData?.get("next") ?? null, "/dashboard");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${appUrl()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) {
    logger.error("OAuth Google fallido", { code: error?.code });
    redirect("/login?error=oauth", RedirectType.replace);
  }
  // `replace`: la pantalla de entrada no queda en el historial detrás de Google. La vuelta
  // (/auth/callback) es un 302, que tampoco deja entrada propia.
  redirect(data.url, RedirectType.replace);
}

/**
 * Alta desde /empezar. Es el paso 1 de 3 del camino de compra: crea la cuenta,
 * abre la sesión y manda a pagar. Cuenta ANTES del pago, como recomienda Stripe
 * («Create the customer… Save the object's ID to use in the Checkout Session»),
 * para que si el pago se cae la persona no quede en el limbo: su cuenta existe y
 * al volver retoma con un botón.
 *
 * Sin confirmación de correo por enlace. La cuenta nace confirmada y el pago la
 * verifica de hecho: Stripe muestra el correo bloqueado en el checkout y le manda
 * el recibo. Es lo que hacen YNAB, Notion, Linear y Copilot; y en producción el
 * paso de confirmar por correo tardaba 48 horas en promedio — era donde la gente
 * se quedaba.
 *
 * Si el correo ya tiene cuenta, se intenta iniciar sesión con la contraseña dada:
 * quien abandonó en Stripe y vuelve por la landing cae acá con sus mismas
 * credenciales, y tiene que poder seguir sin que le digamos «ese correo ya
 * existe». Si la contraseña no coincide, sí se le dice.
 */
export async function empezarAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = empezarSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    plan: formData.get("plan"),
    periodo: formData.get("periodo"),
    acepta_terminos: formData.get("acepta_terminos"),
  });
  // Nunca la contraseña: `values` vuelve al navegador dentro del estado.
  const values = {
    email: String(formData.get("email") ?? ""),
    plan: String(formData.get("plan") ?? ""),
    periodo: String(formData.get("periodo") ?? ""),
    acepta_terminos: String(formData.get("acepta_terminos") ?? ""),
  };
  if (!parsed.success) {
    return { ok: false, fieldErrors: zodToFieldErrors(parsed.error.issues), values };
  }
  const { email, password, plan, periodo } = parsed.data;
  if (!esPlanEnVenta(plan, tiersV2Enabled())) {
    return { ok: false, fieldErrors: { plan: "Elegí un plan" }, values };
  }

  const ip = clientIpFromHeaders(await headers());
  const rl = await rateLimit(`signup:ip:${ip}`, RATE_LIMITS.auth);
  if (!rl.ok) return { ok: false, message: TOO_MANY, values };

  const supabase = await createSupabaseServerClient();
  const admin = createServiceRoleClient();
  const { data: creado, error: errCrear } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (errCrear) {
    const yaExiste = /already|exist|registered/i.test(errCrear.message);
    if (!yaExiste) {
      logger.warn("empezar: createUser falló", { code: errCrear.code });
      // Reintentar con la misma nunca funciona: se dice en el campo que hay que cambiar.
      if (errCrear.code === "weak_password") {
        return { ok: false, fieldErrors: { password: CONTRASENA_FILTRADA }, values };
      }
      return {
        ok: false,
        message: "No pudimos crear tu cuenta. Intentá de nuevo en un momento.",
        values,
      };
    }
    const { data: sesion, error: errEntrar } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (errEntrar) {
      return {
        ok: false,
        fieldErrors: {
          email: "Ese correo ya tiene cuenta. Iniciá sesión con tu contraseña o recuperala.",
        },
        values,
      };
    }
    // Cuenta que ya existía: acaba de marcar la casilla, así que su aceptación vale
    // igual, y con la versión de hoy.
    if (sesion.user) await registrarAceptacionConServicio(sesion.user.id);
  } else {
    if (creado.user) await registrarAceptacionConServicio(creado.user.id);
    const { error: errEntrar } = await supabase.auth.signInWithPassword({ email, password });
    if (errEntrar) {
      logger.error("empezar: cuenta creada pero no se pudo abrir sesión", { code: errEntrar.code });
      return {
        ok: false,
        message: "Tu cuenta quedó creada. Iniciá sesión para continuar al pago.",
        values,
      };
    }
  }

  redirect(`/empezar/pagar?plan=${plan}&periodo=${periodo}`);
}

/**
 * «Reanudar pago» de /empezar. Es una acción del servidor y no un <form
 * method="get"> hacia /empezar/pagar A PROPÓSITO: la CSP lleva `form-action
 * 'self'`, y Chrome la aplica también a la REDIRECCIÓN de un envío de
 * formulario — el 307 de /empezar/pagar hacia checkout.stripe.com quedaba
 * bloqueado en silencio y la persona se quedaba mirando la misma pantalla.
 * Con una acción, la redirección la ejecuta el router de Next, no el envío.
 */
export async function reanudarPagoAction(formData: FormData): Promise<void> {
  const plan = formData.get("plan");
  const seguro = esPlanEnVenta(plan, tiersV2Enabled()) ? plan : planDestacado(tiersV2Enabled());
  const periodo = formData.get("periodo") === "anual" ? "anual" : "mensual";
  redirect(`/empezar/pagar?plan=${seguro}&periodo=${periodo}`);
}

export async function signOutAction(next?: string | FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  // `next` llega como string cuando se hace bind/llamada directa (móvil → "/m/login"); como
  // FormData cuando es la acción de un <form> web → cae al fallback. safeInternalPath solo admite
  // rutas internas (evita open-redirects a URLs absolutas/externas).
  //
  // El fallback web es la LANDING, no /login. Cerrar sesión te dejaba en una pantalla de
  // login sin ningún enlace de vuelta —ni el logotipo era un link—, y como / expulsaba a
  // quien tuviera sesión, la página principal quedaba inalcanzable. La landing es la puerta
  // con las dos acciones: volver a entrar, o registrarse. Es también el default de Rails y
  // Laravel; YNAB manda al login, pero su login sí tiene por dónde salir.
  redirect(safeInternalPath(next, "/"));
}
