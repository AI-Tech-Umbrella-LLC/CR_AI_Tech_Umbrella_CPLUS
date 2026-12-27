/**
 * Avisos de pago en la app de Android, del lado de la web. Lo que hay que demostrar: qué paso se ve
 * según lo que diga el teléfono, que la explicación dice lo que Google Play exige, que se borra al
 * salir o al cambiar de cuenta, y que encender el Android no le quita la llave al iPhone.
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  capacitorAvisosAndroid,
  type AppDelTelefono,
  type EstadoAvisosAndroid,
} from "@/lib/capacitor/native";
import { androidAvisosEnabled } from "@/lib/flags";
import {
  EXPLICACION,
  PERMISO,
  gruposDeApps,
  notasDeAvisos,
  pasoDeAvisos,
  rotuloDeEncender,
  situacionDeAvisos,
} from "../../src/app/(mobile)/m/lib/avisos-de-pago";

const AHORA = Date.parse("2027-01-15T12:00:00Z");
const DIA = 86_400_000;

const estado = (o: Partial<EstadoAvisosAndroid> = {}): EstadoAvisosAndroid => ({
  disponible: true,
  acceso: true,
  aceptado: true,
  encendido: true,
  llaveId: "llave-1",
  cuenta: "cuenta-a",
  apps: ["com.ejemplo.banco"],
  encendidoDesde: AHORA - DIA,
  ultimoEnvio: 0,
  ultimoResultado: "",
  ultimaPerdida: 0,
  pendientes: 0,
  admiteMensajes: true,
  ...o,
});
const apagado = (o: Partial<EstadoAvisosAndroid> = {}) =>
  estado({ encendido: false, llaveId: "", encendidoDesde: 0, apps: [], ...o });

describe("qué paso se ve", () => {
  it("la explicación va antes que el permiso, aunque el sistema ya lo tenga dado", () => {
    expect(pasoDeAvisos(apagado({ aceptado: false, acceso: false }))).toBe("explicacion");
    expect(pasoDeAvisos(apagado({ aceptado: false, acceso: true }))).toBe("explicacion");
  });
  it("después el permiso, y después las apps", () => {
    expect(pasoDeAvisos(apagado({ acceso: false }))).toBe("permiso");
    expect(pasoDeAvisos(apagado())).toBe("apps");
  });
  it("encendido, desconectado y teléfono que no lo permite", () => {
    expect(pasoDeAvisos(estado())).toBe("encendido");
    // Sin perder las apps, y también si mientras tanto le quitaron el permiso.
    for (const ultimoResultado of ["llave-revocada", "desactivado", "sin-plan"]) {
      const e = apagado({ apps: ["com.ejemplo.banco"], ultimoResultado });
      expect(pasoDeAvisos(e)).toBe("desconectado");
      expect(pasoDeAvisos({ ...e, acceso: false })).toBe("desconectado");
    }
    expect(pasoDeAvisos(apagado({ disponible: false }))).toBe("no-compatible");
  });
});

describe("cómo está", () => {
  const situacion = (o: Partial<EstadoAvisosAndroid> = {}, plan = true) =>
    situacionDeAvisos(estado(o), plan, AHORA);

  it("«Encendido» hasta el primer aviso anotado; recién ahí, «Funcionando»", () => {
    expect(situacion()).toMatchObject({ tono: "bien", titulo: "Encendido", accion: null });
    expect(situacion({ ultimoEnvio: AHORA - 1000 })).toMatchObject({ titulo: "Funcionando" });
    expect(situacion({ ultimoEnvio: AHORA - 1000 }).texto).toMatch(/^Último aviso anotado: /);
  });
  it("si quitaron el permiso desde el sistema, lo dice y lleva a los ajustes", () => {
    expect(situacion({ acceso: false })).toMatchObject({
      titulo: "Falta el permiso",
      accion: "abrir-ajustes",
    });
  });
  it("desconectado ofrece reconectar; el plan que no lo incluye manda antes que todo", () => {
    expect(situacion({ encendido: false, ultimoResultado: "llave-revocada" }).accion).toBe(
      "reconectar",
    );
    expect(situacion({ encendido: false, ultimoResultado: "sin-plan" }).accion).toBe("reconectar");
    expect(situacion({ encendido: false, ultimoResultado: "sin-plan" }, false).accion).toBe(
      "ver-plan",
    );
    expect(situacion({}, false).accion).toBe("ver-plan");
  });
  it("hace días que no llega nada: cuenta desde el último aviso o desde que se encendió", () => {
    const encendidoDesde = AHORA - 9 * DIA;
    expect(situacion({ encendidoDesde }).titulo).toBe("Hace 9 días que no llega ningún aviso");
    expect(situacion({ encendidoDesde, ultimoEnvio: AHORA - 6 * DIA }).titulo).toContain("6 días");
    expect(situacion({ encendidoDesde, ultimoEnvio: AHORA - DIA }).tono).toBe("bien");
  });
  it("lo que espera, lo que se perdió y lo que no se pudo leer también se dicen", () => {
    const notas = (o: Partial<EstadoAvisosAndroid>) => notasDeAvisos(estado(o), AHORA).join(" ");
    expect(notas({})).toBe("");
    expect(notas({ pendientes: 1 })).toMatch(/^1 aviso todavía no llegó a tu cuenta/);
    expect(notas({ pendientes: 3 })).toMatch(/^3 avisos todavía no llegaron a tu cuenta/);
    expect(notas({ ultimaPerdida: AHORA - DIA })).toContain("Revisá si te falta anotar un pago");
    expect(notas({ ultimaPerdida: AHORA - 8 * DIA })).toBe("");
    expect(notas({ ultimoResultado: "no-leido" })).toContain("anotalo a mano");
  });
});

describe("elegir las apps", () => {
  const apps: AppDelTelefono[] = [
    { id: "com.ejemplo.juego", nombre: "Bancarrota, el juego", mensajes: false },
    { id: "com.ejemplo.sms", nombre: "Mensajes", mensajes: true },
    { id: "com.ejemplo.banco", nombre: "Banco Ejemplo", mensajes: false },
    { id: "com.google.android.apps.walletnfcrel", nombre: "Cartera", mensajes: false },
    { id: "com.ejemplo.musica", nombre: "Música", mensajes: false },
  ];
  it("billeteras y bancos arriba, y mensajes aparte y al final", () => {
    const g = gruposDeApps(apps, "");
    expect(g.map((x) => x.id)).toEqual(["sugeridas", "otras", "mensajes"]);
    expect(g[0]?.apps.map((a) => a.nombre)).toEqual(["Banco Ejemplo", "Cartera"]);
    expect(g[1]?.apps.map((a) => a.nombre)).toEqual(["Bancarrota, el juego", "Música"]);
  });
  it("busca sin tildes y no muestra grupos vacíos", () => {
    expect(gruposDeApps(apps, " musica ").map((x) => x.id)).toEqual(["otras"]);
    expect(gruposDeApps(apps, "zzz")).toEqual([]);
  });
  it("el botón dice con cuántas", () => {
    expect(rotuloDeEncender(0)).toBe("Leer notificaciones");
    expect(rotuloDeEncender(1)).toBe("Leer notificaciones de 1 app");
    expect(rotuloDeEncender(2)).toBe("Leer notificaciones de 2 apps");
  });
});

describe("la explicación destacada", () => {
  const todo = JSON.stringify(EXPLICACION);
  it("dice qué se lee, de cuáles apps, para qué, que se manda, aun cerrada, y cómo se apaga", () => {
    for (const parte of [
      "notificaciones",
      "apps que elijas",
      "manda a tu cuenta",
      "cuando la app está cerrada",
      "Para anotar tus gastos",
      "Cuando quieras",
    ]) {
      expect(todo).toContain(parte);
    }
  });
  it("nombra todo lo que el teléfono lee y manda", () => {
    const [seLee, seManda] = EXPLICACION.puntos.map((p) => p.texto);
    const java = readFileSync(
      "mobile-shell/android/app/src/avisos/java/com/compoundascend/cartera/avisos/PagoEnCola.java",
      "utf8",
    );
    const campos = [...java.matchAll(/\\"(\w+)\\":" \+ entreComillas/g)].map((m) => m[1]);
    expect(campos).toEqual(["app", "titulo", "subtitulo", "texto", "fecha"]);
    for (const algo of ["título", "subtítulo", "texto"]) {
      expect(seLee).toContain(algo);
      expect(seManda).toContain(algo);
    }
    expect(seManda).toContain("qué app avisó");
    expect(seManda).toContain("la fecha y la hora");
  });
  it("no usa palabras técnicas", () => {
    expect(todo + JSON.stringify(PERMISO)).not.toMatch(/propuesta|token|sincroniz|ingesta/i);
  });
});

describe("en el teléfono", () => {
  function montar(plataforma: "android" | "ios" | "web", conPlugin = true) {
    vi.stubGlobal("window", {
      Capacitor: {
        isNativePlatform: () => plataforma !== "web",
        getPlatform: () => plataforma,
        isPluginAvailable: (n: string) =>
          plataforma === "android" && conPlugin && n === "AvisosDePago",
        Plugins: { AvisosDePago: {} },
      },
    });
  }
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_ANDROID_AVISOS", "1");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("solo existe en Android y con el plugin", () => {
    montar("android");
    expect(capacitorAvisosAndroid()).not.toBeNull();
    montar("android", false);
    expect(capacitorAvisosAndroid()).toBeNull();
    montar("ios");
    expect(capacitorAvisosAndroid()).toBeNull();
    montar("web");
    expect(capacitorAvisosAndroid()).toBeNull();
  });

  it("la bandera es estricta", () => {
    expect(androidAvisosEnabled()).toBe(true);
    for (const valor of ["", "0", "true"]) {
      vi.stubEnv("NEXT_PUBLIC_ANDROID_AVISOS", valor);
      expect(androidAvisosEnabled()).toBe(false);
    }
  });
});

describe("el cableado", () => {
  const leer = (p: string) => readFileSync(p, "utf8");
  const M = "src/app/(mobile)/m";
  const pantalla = leer(`${M}/components/v2/avisos-de-pago-v2.tsx`);

  it("la pantalla usa solo las clases del kit", () => {
    expect(pantalla).not.toMatch(/className="(?!mkv?-)/);
    expect(pantalla).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
  });
  it("al apagarlo desde la pantalla, primero se borra del teléfono y después se revoca", () => {
    expect(pantalla).toMatch(/await plugin\.apagar\(\);\s+if \(estado\.llaveId\) await revocar/);
  });
  it("«Aceptar» y «Ahora no» tienen la misma cara", () => {
    const clase = (boton: string) =>
      pantalla
        .slice(0, pantalla.indexOf(boton))
        .match(/className="(mk-btn[^"]*)"/g)
        ?.at(-1);
    expect(clase("{EXPLICACION.aceptar}")).toBe('className="mk-btn mk-sec"');
    expect(clase("{EXPLICACION.ahoraNo}")).toBe('className="mk-btn mk-sec"');
  });
  it("cerrar sesión, salir desde el candado y borrar la cuenta lo borran del teléfono", () => {
    for (const p of [
      `${M}/components/cerrar-sesion-form.tsx`,
      `${M}/components/app-lock-overlay.tsx`,
      "src/modules/account/components/delete-account-button.tsx",
    ]) {
      expect(leer(p)).toContain('"/m/login?salida=1"');
      expect(leer(p)).not.toContain('"/m/login"');
    }
    expect(leer(`${M}/login/page.tsx`)).toContain("{salida ? <SoltarAvisosAndroid /> : null}");
    expect(leer(`${M}/components/soltar-avisos-android.tsx`)).toMatch(/\?\.apagar\(\)/);
  });
  it("al abrir la app se revisa de quién es, sin depender de la bandera", () => {
    const arranque = leer(`${M}/components/purchases-bootstrap.tsx`);
    expect(arranque).toContain(
      "capacitorAvisosAndroid()?.cuidar({ cuenta: userId, vigente: avisosAndroid })",
    );
    expect(leer(`${M}/components/armazon-app.tsx`)).toMatch(
      /\{user \? \(\s*<PurchasesBootstrap userId=\{user\.id\} avisosAndroid=\{androidAvisosEnabled\(\)\} \/>/,
    );
  });
  it("el plugin se llama igual en Java y en la web", () => {
    const java = leer(
      "mobile-shell/android/app/src/avisos/java/com/compoundascend/cartera/avisos/AvisosPlugin.java",
    );
    expect(java).toContain('@CapacitorPlugin(name = "AvisosDePago")');
    const metodos = [...java.matchAll(/@PluginMethod\s+public void (\w+)/g)].map((m) => m[1]);
    expect(metodos.sort()).toEqual(
      [
        "abrirAcceso",
        "aceptar",
        "apagar",
        "apps",
        "cuidar",
        "encender",
        "estado",
        "guardarApps",
      ].sort(),
    );
  });
  it("el binario de siempre no lo trae: nada de los avisos vive en src/main", () => {
    // El manifiesto final de cada release lo revisa «Android shell» (scripts/revisar-avisos.mjs).
    const app = "mobile-shell/android/app";
    for (const f of [
      "AndroidManifest.xml",
      "java/com/compoundascend/cartera/MainActivity.java",
      "res/values/strings.xml",
    ]) {
      expect(leer(`${app}/src/main/${f}`)).not.toMatch(
        /avisos\b|NOTIFICATION_LISTENER|<queries>|SMS_DELIVER/i,
      );
    }
    expect(leer(`${app}/build.gradle`)).toContain(
      "def avisosEnRelease = findProperty('avisos') == 'true'",
    );
  });
  it("nada del shell escribe en Logcat", () => {
    const dir = "mobile-shell/android/app/src/avisos/java/com/compoundascend/cartera/avisos";
    for (const f of [
      "AlmacenCifrado",
      "Avisos",
      "AvisosJob",
      "AvisosListener",
      "AvisosPlugin",
      "EnvioHttp",
      "FiltroAvisos",
      "NucleoAvisos",
    ]) {
      expect(leer(`${dir}/${f}.java`)).not.toMatch(
        /\bLog\.|Logger|System\.(out|err)|printStackTrace/,
      );
    }
  });
});
