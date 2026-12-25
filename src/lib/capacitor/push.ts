/**
 * Avisos push del lado del teléfono: pedir el permiso, registrar el token y olvidarlo. Solo
 * cliente. Nada lanza: cada función devuelve un resultado o no hace nada.
 *
 * Detrás de `pushEnabled()`. Con la bandera apagada, en el navegador o en un binario sin el plugin,
 * `pushDisponible()` da null y todo es no-op: ni una llamada nativa ni una al servidor.
 *
 * El teléfono guarda en localStorage `{ userId, token }` SOLO cuando la persona dijo que sí en este
 * teléfono y el servidor lo registró. Ese estado, y no el permiso, decide si se vuelve a registrar:
 * en Android 12 o anterior el permiso da "granted" sin que nadie lo haya pedido.
 *
 * El token no se loguea nunca.
 */
import { pushEnabled } from "@/lib/flags";
import { olvidarDispositivoAction, registrarDispositivoAction } from "@/lib/push/actions";

import {
  capacitorPlatform,
  capacitorPush,
  type PluginListenerHandle,
  type PushNotificationsPlugin,
} from "./native";

/** Dónde vive el estado de este teléfono. */
export const CLAVE_PUSH = "ca.push-telefono";

/** El canal de Android al que manda el servidor (`CANAL_ANDROID` en src/lib/push/fcm.ts). */
export const CANAL_RITMO = { id: "ritmo", name: "Recordatorios", importance: 3 } as const;

/** Desde que la persona dio el permiso hasta que el servidor guardó el token. */
const TOPE_ACTIVAR_MS = 10_000;
/** Olvidar el teléfono nunca demora más que esto un cierre de sesión. */
const TOPE_DESACTIVAR_MS = 3_000;

export type EstadoPush = { userId: string; token: string };
export type ResultadoActivar = "activo" | "denegado" | "fallo";
/** Cómo está este teléfono para esta cuenta. */
export type EstadoDelTelefono = "activo" | "apagado" | "denegado";

/** El plugin, solo si la bandera está prendida y el binario lo trae. */
export function pushDisponible(): PushNotificationsPlugin | null {
  if (!pushEnabled()) return null;
  const plataforma = capacitorPlatform();
  if (plataforma === "web") return null;
  return capacitorPush();
}

export function leerEstadoPush(): EstadoPush | null {
  try {
    const crudo = localStorage.getItem(CLAVE_PUSH);
    if (!crudo) return null;
    const v = JSON.parse(crudo) as { userId?: unknown; token?: unknown } | null;
    return typeof v?.userId === "string" && typeof v?.token === "string"
      ? { userId: v.userId, token: v.token }
      : null;
  } catch {
    return null;
  }
}

function guardarEstado(estado: EstadoPush): void {
  try {
    localStorage.setItem(CLAVE_PUSH, JSON.stringify(estado));
  } catch {
    /* sin almacenamiento: el próximo arranque no vuelve a registrar, y el servidor ya lo tiene */
  }
}

function borrarEstado(): void {
  try {
    localStorage.removeItem(CLAVE_PUSH);
  } catch {
    /* nada que borrar */
  }
}

/** Gana lo que llegue primero: la promesa o el tope. El reloj se limpia en los dos casos. */
function conTope<T>(promesa: Promise<T>, ms: number, alVencer: T): Promise<T> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const tope = new Promise<T>((resolver) => {
    reloj = setTimeout(() => resolver(alVencer), ms);
  });
  return Promise.race([promesa, tope]).finally(() => clearTimeout(reloj));
}

function plataformaNativa(): "ios" | "android" | null {
  const p = capacitorPlatform();
  return p === "web" ? null : p;
}

/**
 * Pone los listeners, llama a `register()` y espera el token. Los listeners van ANTES de
 * `register()`: en iOS el evento "registration" no se guarda, y si llega sin nadie escuchando se
 * pierde. Se retiran siempre, llegue el token, un error o nada.
 */
async function pedirToken(plugin: PushNotificationsPlugin): Promise<string | null> {
  let entregar: (token: string | null) => void = () => {};
  const llegada = new Promise<string | null>((resolver) => {
    entregar = resolver;
  });
  const handles: PluginListenerHandle[] = [];
  try {
    handles.push(
      await plugin.addListener("registration", (t) =>
        entregar(typeof t?.value === "string" && t.value ? t.value : null),
      ),
    );
    handles.push(await plugin.addListener("registrationError", () => entregar(null)));
    await plugin.register();
    // Con tope propio: si el token no llega nunca, los listeners se retiran igual y el próximo
    // intento no encuentra un juego viejo todavía escuchando.
    return await conTope(llegada, TOPE_ACTIVAR_MS, null);
  } finally {
    for (const h of handles) void h.remove().catch(() => {});
  }
}

/**
 * Sube cada vez que se apaga o se sale de la cuenta. Un registro que empezó antes ya no vale: no
 * guarda el estado, y si el servidor alcanzó a guardar el token, lo olvida.
 */
let generacion = 0;

/** Token → servidor → estado. El estado se guarda recién con el `ok` del servidor. */
async function registrar(plugin: PushNotificationsPlugin, userId: string): Promise<boolean> {
  const mia = generacion;
  const plataforma = plataformaNativa();
  if (!plataforma) return false;
  if (plataforma === "android") await plugin.createChannel({ ...CANAL_RITMO });
  const token = await pedirToken(plugin);
  if (!token || mia !== generacion) return false;
  const res = await registrarDispositivoAction({ plataforma, token });
  if (!res?.ok) return false;
  if (mia !== generacion) {
    // Apagaron o salieron mientras el servidor lo guardaba: que lo olvide, y el estado no vuelve.
    await olvidarDispositivoAction(token).catch(() => null);
    return false;
  }
  // Si llega tarde, pasado el tope, se guarda igual: el servidor ya lo tiene, y el estado tiene que
  // decir la verdad para que «Desactivar» lo pueda olvidar.
  guardarEstado({ userId, token });
  return true;
}

/**
 * Un solo registro en vuelo a la vez, y con él un solo juego de listeners: dos llamadas seguidas
 * (el armazón que se monta dos veces, dos toques al interruptor) comparten la misma. Se libera
 * cuando el registro termina de verdad, no cuando vence el tope de quien espera.
 */
let enVuelo: Promise<boolean> | null = null;

function registrarUnaVez(plugin: PushNotificationsPlugin, userId: string): Promise<boolean> {
  if (!enVuelo) {
    const este: Promise<boolean> = registrar(plugin, userId)
      .catch(() => false)
      .finally(() => {
        // Solo si sigue siendo el de turno: `desactivarPush` pudo soltarlo y otro ya empezó.
        if (enVuelo === este) enVuelo = null;
      });
    enVuelo = este;
  }
  return conTope(enVuelo, TOPE_ACTIVAR_MS, false);
}

/**
 * Cuando la persona dice que sí: pide el permiso (si hace falta), crea el canal de Android y
 * registra el teléfono. El tope de 10 s corre desde que hay permiso: el tiempo que la persona se
 * toma para leer el diálogo del sistema no cuenta.
 */
export async function activarPush(userId: string): Promise<ResultadoActivar> {
  const plugin = pushDisponible();
  if (!plugin) return "fallo";
  try {
    let permiso = (await plugin.checkPermissions()).receive;
    if (permiso === "denied") return "denegado";
    if (permiso !== "granted") permiso = (await plugin.requestPermissions()).receive;
    if (permiso !== "granted") return "denegado";
    return (await registrarUnaVez(plugin, userId)) ? "activo" : "fallo";
  } catch {
    return "fallo";
  }
}

/**
 * Al abrir la app. Nunca pregunta nada:
 *  · sin estado, no hace nada (la persona no dijo que sí en este teléfono);
 *  · con el estado de OTRA cuenta, se da de baja y lo borra: los avisos de quien salió no le
 *    llegan a quien entró;
 *  · con el de esta cuenta y el permiso todavía dado, vuelve a registrar: los tokens cambian;
 *  · con el de esta cuenta y el permiso retirado en los ajustes del teléfono, lo desactiva: si no,
 *    el servidor sigue mandando avisos que nadie ve en vez de caer al correo.
 */
export async function refrescarPush(userId: string): Promise<void> {
  const estado = leerEstadoPush();
  if (!estado) return;
  const plugin = pushDisponible();
  if (!plugin) return;
  try {
    if (estado.userId !== userId) {
      await conTope(
        plugin.unregister().catch(() => {}),
        TOPE_DESACTIVAR_MS,
        undefined,
      );
      borrarEstado();
      return;
    }
    if ((await plugin.checkPermissions()).receive !== "granted") {
      await desactivarPush();
      return;
    }
    await registrarUnaVez(plugin, userId);
  } catch {
    /* el próximo arranque lo intenta de nuevo */
  }
}

/**
 * Apagar en este teléfono, o salir de la cuenta: el servidor lo olvida, el teléfono se da de baja y
 * se borra el estado. Lo del servidor y lo del teléfono van en paralelo: con el servidor lento, la
 * baja del teléfono no lo espera. Si el servidor falla, igual se da de baja y se borra. Nunca demora
 * más de 3 s. Un registro que estaba en vuelo queda sin valor (ver `generacion`).
 */
export async function desactivarPush(): Promise<void> {
  const plugin = pushDisponible();
  if (!plugin) return;
  generacion += 1;
  enVuelo = null;
  const estado = leerEstadoPush();
  if (!estado) return;
  const trabajo = Promise.all([
    olvidarDispositivoAction(estado.token).catch(() => null),
    plugin.unregister().catch(() => {}),
  ]).then(() => undefined);
  await conTope(trabajo, TOPE_DESACTIVAR_MS, undefined).catch(() => {});
  borrarEstado();
}

/**
 * Para la fila de Cuenta y la invitación: si este teléfono ya avisa, o si el permiso está negado.
 * Con `userId` null vale el estado guardado de quien sea: el de otra cuenta ya lo borró
 * `refrescarPush` al abrir la app.
 */
export async function estadoDelTelefono(userId: string | null): Promise<EstadoDelTelefono> {
  const plugin = pushDisponible();
  if (!plugin) return "apagado";
  try {
    const permiso = (await plugin.checkPermissions()).receive;
    if (permiso === "denied") return "denegado";
    const estado = leerEstadoPush();
    const deEstaCuenta = estado !== null && (userId === null || estado.userId === userId);
    return permiso === "granted" && deEstaCuenta ? "activo" : "apagado";
  } catch {
    return "apagado";
  }
}

/**
 * La cuenta con la que está abierta la app, para la fila de Cuenta, que no la recibe. La fija el
 * armazón (`PushBootstrap`) al montarse y la borra al desmontarse.
 */
let cuentaDelArmazon: string | null = null;

export function fijarCuentaDelArmazon(userId: string | null): void {
  cuentaDelArmazon = userId;
}

export function cuentaDelArmazonActual(): string | null {
  return cuentaDelArmazon;
}
