/**
 * Avisos de pago en la app de Android: qué paso se ve, qué dice y qué apps se sugieren. Puro: recibe
 * lo que contesta el teléfono y devuelve textos ya decididos. Lo pinta `avisos-de-pago-v2`.
 */
import type { AppDelTelefono, EstadoAvisosAndroid } from "@/lib/capacitor/native";
import { formateadorFecha } from "@/lib/format";

/** Con el acceso dado y sin ningún pago en este plazo, se dice y se ofrece qué revisar. */
const DIAS_SIN_NOVEDAD = 5;
const DIA_MS = 24 * 60 * 60 * 1000;

export type PasoAvisos =
  "no-compatible" | "explicacion" | "permiso" | "apps" | "desconectado" | "encendido";

/** Motivos por los que el teléfono dejó de mandar. Quedan las apps, para volver a conectar. */
const DESCONECTADO = ["llave-revocada", "desactivado", "sin-plan"];

/** El paso sale entero del teléfono: salir de la explicación sin aceptar vuelve a mostrarla. */
export function pasoDeAvisos(e: EstadoAvisosAndroid): PasoAvisos {
  if (!e.disponible) return "no-compatible";
  if (!e.aceptado) return "explicacion";
  if (e.encendido) return "encendido";
  if (DESCONECTADO.includes(e.ultimoResultado) && e.apps.length > 0) return "desconectado";
  return e.acceso ? "apps" : "permiso";
}

export const NOMBRE = "Pagos por notificación";

/**
 * La explicación destacada (Google Play, Datos del usuario). Dice qué se lee, de cuáles apps, para
 * qué, que se manda a CARTERA+ aunque la app esté cerrada y cómo se apaga. Tiene que coincidir con
 * `AvisosListener.leer` y `PagoEnCola.cuerpoJson`: si eso cambia, cambia acá en el mismo PR.
 */
export const EXPLICACION = {
  titulo: "Anotá pagos desde tus notificaciones",
  resumen:
    "CARTERA+ lee las notificaciones de las apps que elijas y manda a tu cuenta las que parecen un pago, también cuando la app está cerrada o no la estás usando.",
  puntos: [
    {
      titulo: "Qué se lee",
      texto:
        "El título, el subtítulo y el texto de las notificaciones de las apps que elijas, como Google Wallet o la de tu banco. De las demás apps no leemos el texto.",
    },
    {
      titulo: "Qué se manda a CARTERA+",
      texto:
        "Solo lo que parece un pago: qué app avisó, el título, el subtítulo, el texto, la fecha y la hora. Lo que menciona claves, códigos o contraseñas se descarta en tu teléfono.",
    },
    {
      titulo: "Para qué",
      texto:
        "Para anotar tus gastos. Si compartís tu hogar, sus integrantes también los ven. No vendemos esta información ni la usamos para publicidad.",
    },
    {
      titulo: "Cómo se apaga",
      texto: `Cuando quieras, en Cuenta, dentro de ${NOMBRE}, o en los ajustes de tu teléfono.`,
    },
  ],
  aceptar: "Aceptar y continuar",
  ahoraNo: "Ahora no",
} as const;

export const PERMISO = {
  titulo: "Dale acceso a CARTERA+",
  texto:
    "Se abre una pantalla de Android. Encendé el acceso a notificaciones y volvé acá. Si ves una lista de apps, buscá CARTERA+.",
  aviso:
    "Android te va a decir que CARTERA+ puede leer todas tus notificaciones: el permiso es uno solo para todas las apps. Nosotros leemos el texto solo de las que elijas en el paso siguiente.",
  boton: "Abrir los ajustes del teléfono",
  trabado: "¿Android no te deja encenderlo?",
  trabadoTexto:
    "Pasa si instalaste la app desde un archivo. En los ajustes del teléfono entrá a Aplicaciones, elegí CARTERA+, tocá los tres puntos de arriba y elegí «Permitir configuración restringida» o «Permitir ajustes restringidos». Después volvé a intentarlo.",
  sigueDado:
    "Android todavía le da acceso a CARTERA+. Mientras esto esté apagado no leemos nada; si querés, quitale también el permiso.",
} as const;

export type SituacionAvisos = {
  tono: "bien" | "atencion";
  titulo: string;
  texto: string;
  accion: "abrir-ajustes" | "reconectar" | "ver-plan" | null;
};

const dia = (ms: number): string =>
  formateadorFecha({ day: "numeric", month: "long" }).format(new Date(ms));

function cuando(ms: number): string {
  return formateadorFecha({
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(ms));
}

/** Cómo está, ya encendido o desconectado: una sola situación, la que pide hacer algo primero. */
export function situacionDeAvisos(
  e: EstadoAvisosAndroid,
  planIncluye: boolean,
  ahora: number,
): SituacionAvisos {
  if (!planIncluye) {
    return {
      tono: "atencion",
      titulo: "Tu plan no incluye esta función",
      texto: "Tus pagos no se están anotando desde las notificaciones.",
      accion: "ver-plan",
    };
  }
  if (!e.encendido) {
    return {
      tono: "atencion",
      titulo: "Este teléfono se desconectó",
      texto:
        "Se desconectó desde tu cuenta de CARTERA+, así que tus pagos no se están anotando desde las notificaciones.",
      accion: "reconectar",
    };
  }
  if (!e.acceso) {
    return {
      tono: "atencion",
      titulo: "Falta el permiso",
      texto:
        "CARTERA+ ya no tiene acceso a tus notificaciones, así que tus pagos no se están anotando. Si lo quitaste vos, terminá de apagarlo acá abajo.",
      accion: "abrir-ajustes",
    };
  }
  const desde = Math.max(e.ultimoEnvio, e.encendidoDesde);
  const dias = Math.floor((ahora - desde) / DIA_MS);
  if (dias >= DIAS_SIN_NOVEDAD) {
    return {
      tono: "atencion",
      titulo: `Hace ${dias} días que no llega ningún aviso`,
      texto:
        "Si no pagaste nada, está todo bien. Si pagaste, revisá que la app de tu banco muestre notificaciones y que esté entre las que elegiste. Si tu teléfono limita apps para ahorrar batería, permitile a CARTERA+ funcionar sin ese límite.",
      accion: null,
    };
  }
  return e.ultimoEnvio
    ? {
        tono: "bien",
        titulo: "Funcionando",
        texto: `Último aviso anotado: ${cuando(e.ultimoEnvio)}`,
        accion: null,
      }
    : {
        tono: "bien",
        titulo: "Encendido",
        texto: "Cuando llegue el aviso de un pago, lo vas a ver en Transacciones.",
        accion: null,
      };
}

/** Lo que conviene saber además de la situación: lo que espera, lo que se perdió, lo que no se leyó. */
export function notasDeAvisos(e: EstadoAvisosAndroid, ahora: number): string[] {
  const notas: string[] = [];
  if (e.pendientes > 0) {
    notas.push(
      `${e.pendientes === 1 ? "1 aviso todavía no llegó" : `${e.pendientes} avisos todavía no llegaron`} a tu cuenta. Lo seguimos intentando durante 3 días.`,
    );
  }
  if (e.ultimaPerdida > 0 && ahora - e.ultimaPerdida < 7 * DIA_MS) {
    notas.push(
      `Un aviso no se pudo mandar y se borró el ${dia(e.ultimaPerdida)}. Revisá si te falta anotar un pago.`,
    );
  }
  if (e.encendido && e.ultimoResultado === "no-leido") {
    notas.push(
      "El último aviso no se pudo leer como un pago, así que no lo anotamos. Si lo era, anotalo a mano.",
    );
  }
  return notas;
}

const BILLETERAS = [
  "com.google.android.apps.walletnfcrel",
  "com.samsung.android.spay",
  "com.huawei.wallet",
];
/** Por el nombre a la vista, no por una lista de bancos: así sirve en cualquier país. */
const PARECE_BANCO =
  /\b(banco|banca|bank|bac|bcr|bn|bp|scotia|davivienda|promerica|coope\w*|wallet|pay|sinpe|tarjetas?)\b/;

const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export type GrupoDeApps = {
  id: "sugeridas" | "mensajes" | "otras";
  titulo: string;
  nota?: string;
  apps: AppDelTelefono[];
};

/** Billeteras y bancos primero, después el resto y al final mensajes. Ninguna viene marcada. */
export function gruposDeApps(apps: AppDelTelefono[], busqueda: string): GrupoDeApps[] {
  const q = sinTildes(busqueda.trim());
  const sugerida = (a: AppDelTelefono) =>
    BILLETERAS.includes(a.id) || PARECE_BANCO.test(sinTildes(a.nombre));
  const ordenadas = apps
    .filter((a) => sinTildes(a.nombre).includes(q))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const grupos: GrupoDeApps[] = [
    {
      id: "sugeridas",
      titulo: "Billeteras y bancos",
      apps: ordenadas.filter((a) => !a.mensajes && sugerida(a)),
    },
    {
      id: "otras",
      titulo: "Otras apps",
      nota: "Si elegís una app de chat, tu teléfono revisa los mensajes que llegan y manda solo los que parecen avisar un pago ya hecho.",
      apps: ordenadas.filter((a) => !a.mensajes && !sugerida(a)),
    },
    {
      id: "mensajes",
      titulo: "Mensajes de texto",
      nota: "Elegila solo si tu banco te avisa por mensaje de texto. Tu teléfono revisa los mensajes que llegan y manda solo los que parecen avisar un pago ya hecho.",
      apps: ordenadas.filter((a) => a.mensajes),
    },
  ];
  return grupos.filter((g) => g.apps.length > 0);
}

export function rotuloDeEncender(elegidas: number): string {
  return elegidas === 0
    ? "Leer notificaciones"
    : `Leer notificaciones de ${appsALaVista(elegidas)}`;
}

export function appsALaVista(n: number): string {
  return n === 1 ? "1 app" : `${n} apps`;
}
